"""The pages in app/ run their own copies of the optimizers and models. These tests compare them with the Python code."""

import importlib.util
import json
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
import pytest

from optim import gwo, perturb_observe
from problems import DCMotor, PVCurve

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "app"
needs_node = pytest.mark.skipif(shutil.which("node") is None, reason="Node.js is not installed")


def js(expression):
    """Value of a JavaScript expression that can use everything in the model scripts of the pages."""
    code = "\n".join((APP / "src" / f"{name}.js").read_text(encoding="utf-8") for name in ("core", "gwo", "panel", "motor"))
    code += f"\nprocess.stdout.write(JSON.stringify({expression}));"
    run = subprocess.run(["node", "-"], input=code, capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert run.returncode == 0, run.stderr
    return json.loads(run.stdout)


class Tape(np.random.Generator):
    """Plays back the start and the random numbers of a JavaScript pack in the order in which optim/gwo.py asks for them."""

    def __init__(self, start, numbers, per_guess):
        super().__init__(np.random.PCG64(0))
        self.start = np.array(start)
        # JavaScript draws A (and C) for one coordinate and one leader at a time, Python for the whole pack at once
        self.numbers = np.reshape(numbers, (-1, *self.start.shape, 3, per_guess))
        self.calls = 0

    def uniform(self, lb, ub, size):
        return self.start

    def random(self, size):
        _, _, _, leaders, per_guess = self.numbers.shape
        step, k = divmod(self.calls, leaders * per_guess)
        self.calls += 1
        return self.numbers[step][:, :, k // per_guess, k % per_guess]


@needs_node
@pytest.mark.parametrize("use_c", [True, False])
def test_pack_visits_the_same_points(use_c):
    prey = [2.5, -1.8, 0.4]
    out = js(f"""(() => {{
        const prey = {prey}, cost = p => p.reduce((s, v, j) => s + (v - prey[j]) * (v - prey[j]), 0);
        const pack = new Pack({{ cost, lb: [-5, -5, -5], ub: [5, 5, 5], n: 20, iters: 80, seed: 5, useC: {json.dumps(use_c)} }});
        const draw = pack.rand, numbers = [], X = [], lead = [], keep = () => {{ X.push(pack.X); lead.push(pack.lead.map(p => p.slice())); }};
        pack.rand = () => {{ numbers.push(draw()); return numbers[numbers.length - 1]; }};
        for (keep(); !pack.done; keep()) pack.step();
        return {{ numbers, X, lead }};
    }})()""")
    tape = Tape(out["X"][0], out["numbers"], 2 if use_c else 1)
    r = gwo(lambda X: ((X - prey) ** 2).sum(axis=1), [-5] * 3, [5] * 3, n_agents=20, iters=80, rng=tape, use_c=use_c, record=True)
    assert np.allclose(out["X"], r.history, rtol=0, atol=1e-12)
    assert np.allclose(out["lead"], r.leaders, rtol=0, atol=1e-12)


@needs_node
def test_hill_climber_takes_the_same_steps():
    out = js("""(() => {
        const curve = powerCurve(1000, 600), h = new PerturbObserve(.52 - .02);
        return { curve, grid: DGRID, walk: Array.from({ length: 60 }, () => h.tick(d => powerAt(curve, d))) };
    })()""")
    r = perturb_observe(lambda X: -np.interp(X[:, 0], out["grid"], out["curve"]), 0.05, 0.85, evals=60, step=0.02, x0=0.52, record=True)
    assert np.allclose([s["d"] for s in out["walk"]], np.ravel(r.history), atol=1e-12)
    assert np.allclose([s["p"] for s in out["walk"]], -r.trace, atol=1e-9)


@needs_node
def test_panel_model():
    out = js("""({ PV, PANEL, grid: DGRID, curves: [[1000, 1000], [1000, 600], [1000, 250], [600, 60]].map(g => [g, powerCurve(...g)]) })""")
    curve = PVCurve.from_csv(ROOT / "data" / "pv_dataset_digitized.csv")
    for name in "DVI":
        assert np.allclose(out["PV"][name], getattr(curve, name), atol=5e-3)
    spec = importlib.util.spec_from_file_location("fit_panel", APP / "fit_panel.py")
    fit_panel = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(fit_panel)
    for light, p in out["curves"]:
        reference = fit_panel.power_curve(out["PANEL"], curve, *light, d=np.array(out["grid"]))
        assert np.abs(np.array(p) - reference).max() < 0.15, light


@needs_node
def test_motor_model():
    motor = DCMotor.from_json()
    K = np.random.default_rng(3).uniform(0.001, 20, (40, 3))
    out = js(f"({{ MOTOR, cost: {K.tolist()}.map(itae), run: startUp([12.71, 7.84, .78], 3, MOTOR.load) }})")
    for name in ("R", "L", "J", "B", "Kt", "Ke", "V_max", "Ts", "Tf", "gain_min", "gain_max", "speed", "T_end"):
        assert out["MOTOR"][name] == getattr(motor, name), name
    assert np.allclose(out["cost"], motor.itae(motor.simulate(K)), rtol=1e-9)
    r = motor.simulate([12.71, 7.84, 0.78], T_end=3, load=out["MOTOR"]["load"], load_at=out["MOTOR"]["load_at"])
    assert np.allclose(out["run"]["w"], r.speed[:, 0], atol=1e-9)
    assert np.allclose(out["run"]["v"], r.voltage[:, 0], atol=1e-7)


def test_pages_are_built_from_the_current_sources():
    run = subprocess.run([sys.executable, str(APP / "build.py"), "--check"], capture_output=True, text=True)
    assert run.returncode == 0, run.stderr


@pytest.mark.parametrize("page", ["index.html", "lab.html"])
def test_pages_need_no_other_files(page):
    html = (APP / page).read_text(encoding="utf-8")
    for tag in ("<script src=", 'rel="stylesheet"', "@import", "url(fonts", "url(http"):
        assert tag not in html, tag
