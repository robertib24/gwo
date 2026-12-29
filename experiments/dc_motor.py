from dataclasses import replace
from functools import partial

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from optim import de, gwo, pso
from problems import DCMotor, Problem, step_info

from . import style
from .common import markdown_table, mean_std, run_many

N_AGENTS, ITERS = 20, 30
BUDGET = N_AGENTS * ITERS
CLOSE = 0.05  # a run "gets close" once its cost is within 5 % of the reference

ALGORITHMS = {
    "GWO": partial(gwo, n_agents=N_AGENTS, iters=ITERS),
    "PSO": partial(pso, n_agents=N_AGENTS, iters=ITERS),
    "DE": partial(de, n_agents=N_AGENTS, iters=ITERS),
}
ZN = "Ziegler–Nichols"
PUBLISHED = "Published GWO gains"
PUBLISHED_GAINS = np.array([6.8984, 0.5626, 0.9293])  # tuned for the same motor without a voltage limit


def run(out, runs=30):
    style.apply()
    motor = DCMotor.from_json()
    problem = motor.problem()
    # lowest cost known: the best of three long runs, 27,000 simulations in total
    ref = min((de(problem.cost, problem.lb, problem.ub, 60, 150, rng=s) for s in range(3)), key=lambda r: r.f)
    results = {name: run_many(alg, problem, runs) for name, alg in ALGORITHMS.items()}

    gains = {ZN: motor.ziegler_nichols(), PUBLISHED: PUBLISHED_GAINS}
    gains |= {name: _median_run(res).x for name, res in results.items()}
    # two decimals, as you would type them into the controller; the table is computed from these
    gains = {name: np.round(K, 2) for name, K in gains.items()}

    table = _controllers(motor, gains)
    table.to_csv(out / "gains.csv", float_format="%.6g")
    (out / "table.md").write_text(_table(motor, table, runs), encoding="utf-8")
    (out / "optimizers.md").write_text(_optimizer_table(results, ref.f, runs), encoding="utf-8")
    (out / "origin_shift.md").write_text(_origin_table(problem, ref, runs), encoding="utf-8")
    (out / "voltage_limit.md").write_text(_limit_table(motor), encoding="utf-8")

    _plot_response(motor, gains, out / "response.png")
    _plot_convergence(results, ref.f, out / "convergence.png")
    return table


def _median_run(results):
    f = np.array([r.f for r in results])
    return results[int(np.abs(f - np.median(f)).argmin())]


def _controllers(motor, gains):
    test = motor.load_test
    rows = {}
    for name, K in gains.items():
        free = motor.simulate(K, T_end=2 * test["T_end"])  # without the load, long enough to settle
        r = motor.simulate(K, **test)
        speed = r.speed[:, 0] / motor.speed
        after = speed[round(test["load_at"] / motor.Ts) :]
        off = np.flatnonzero(np.abs(after - 1) > 0.02)
        back = off[-1] + 1 if off.size else 0
        rows[name] = {
            "Kp": K[0],
            "Ki": K[1],
            "Kd": K[2],
            "ITAE": motor.itae(motor.simulate(K))[0],
            **step_info(free.t, free.speed[:, 0] / motor.speed),
            "dip": motor.speed * (1 - after.min()),
            "recovery": back * motor.Ts if back < after.size else np.nan,
        }
    return pd.DataFrame(rows).T.rename_axis("controller")


def _seconds(value):
    return "–" if np.isnan(value) else f"{value:.2f}"


def _table(motor, table, runs):
    header = ["Controller", "Kp", "Ki", "Kd", "ITAE [10⁻³ s²]", "Rise [s]", "Settling [s]", "Overshoot [%]",
              "Drop under load [rad/s]", "Recovery [s]"]
    rows = [
        [name, f"{r.Kp:.2f}", f"{r.Ki:.2f}", f"{r.Kd:.2f}", f"{1000 * r.ITAE:.1f}", _seconds(r.rise),
         _seconds(r.settle), f"{r.overshoot:.1f}", f"{r.dip:.1f}", _seconds(r.recovery)]
        for name, r in table.iterrows()
    ]
    test = motor.load_test
    note = (
        f"\nStep from standstill to {motor.speed:g} rad/s. GWO, PSO and DE: the run with the median cost out of {runs}. "
        "Rise: 10–90 %. Settling (without the load) and recovery (after it): until the speed stays within 2 %. "
        f"The load, {test['load']:g} N·m at t = {test['load_at']:g} s, was not part of the tuning.\n"
    )
    return markdown_table(header, rows) + note


def _optimizer_row(results, f_ref):
    f = np.array([r.f for r in results])
    best = np.array([r.curve for r in results])
    close = best <= (1 + CLOSE) * f_ref
    first = np.where(close.any(axis=1), close.argmax(axis=1) + 1, np.inf)
    excess = 100 * (f / f_ref - 1)
    return {
        "ITAE": mean_std(1000 * f, "{:.2f}"),
        "excess": f"{np.median(excess):.1f} (worst {excess.max():.1f})",
        "close": f"{int(close.any(axis=1).sum())}/{f.size}",
        "evals": f"{np.median(first):g}",
    }


def _optimizer_table(results, f_ref, runs):
    header = ["Method", "ITAE [10⁻³ s²]", "Above the reference, median [%]", "Runs within 5 %", "Simulations to 5 % (median)"]
    rows = [[name, *_optimizer_row(res, f_ref).values()] for name, res in results.items()]
    note = (
        f"\n{runs} runs of {N_AGENTS} agents × {ITERS} iterations = {BUDGET} simulations each, same initial positions "
        f"for every method. Reference: {1000 * f_ref:.2f}·10⁻³ s², the best of 27,000 simulations with DE.\n"
    )
    return markdown_table(header, rows) + note


def _origin_table(problem, ref, runs):
    # same controller, same cost; only the origin of the axes the optimizer sees is moved
    middle = (problem.lb + problem.ub) / 2
    frames = [("(0, 0, 0)", np.zeros(3)), ("middle of the range", middle), ("at the reference gains", ref.x)]
    rows = []
    for label, c in frames:
        moved = Problem("DC motor", lambda U, c=c: problem.cost(U + c), problem.lb - c, problem.ub - c, problem.x_opt)
        cells = [label]
        for name in ("GWO", "PSO"):
            row = _optimizer_row(run_many(ALGORITHMS[name], moved, runs), ref.f)
            cells += [row["excess"], row["evals"]]
        rows.append(cells)
    header = ["Origin of the gain axes", "GWO: above the reference [%]", "GWO: simulations to 5 %",
              "PSO: above the reference [%]", "PSO: simulations to 5 %"]
    note = f"\nMedian (and worst) of {runs} runs. The optimizer works on K − c instead of K; the cost is the same.\n"
    return markdown_table(header, rows) + note


def _limit_table(motor):
    # the papers that tune this motor let the controller ask for any voltage, at any rate
    ideal = replace(motor, V_max=np.inf, Ts=1e-3, Tf=1e-3, T_end=1.0)
    rows = []
    for bound in (5, 10, 20, 40):
        cells = [f"{bound}"]
        for case in (replace(ideal, gain_max=bound), replace(motor, gain_max=bound)):
            p = case.problem()
            r = de(p.cost, p.lb, p.ub, n_agents=20, iters=50, rng=0)
            cells += [" / ".join(f"{k:.1f}" for k in r.x), f"{1000 * r.f:.2f}"]
        rows.append(cells)
    header = ["Largest gain allowed", "Ideal drive: Kp / Ki / Kd", "ITAE [10⁻³ s²]", "Real drive: Kp / Ki / Kd",
              "ITAE [10⁻³ s²]"]
    note = (
        "\nBest gains found by one DE run of 1,000 simulations. Ideal drive: no voltage limit, controller at 1 kHz, "
        f"1 s simulated. Real drive: the task solved here, ±{motor.V_max:g} V, controller at {1 / motor.Ts:g} Hz, "
        f"{motor.T_end:g} s simulated.\n"
    )
    return markdown_table(header, rows) + note


def _plot_response(motor, gains, path):
    test = motor.load_test
    shown = {ZN: (style.MUTED, 1.3), PUBLISHED: (style.COLORS["GWO without C"], 1.3), "GWO": (style.COLORS["GWO"], 2.0)}
    label = {PUBLISHED: "published GWO gains", "GWO": "GWO, tuned here"}
    fig, (top, bottom) = plt.subplots(
        2, 1, figsize=(7.2, 5.2), sharex=True, gridspec_kw={"height_ratios": [1.5, 1], "hspace": 0.12}
    )
    for name, (color, lw) in shown.items():
        r = motor.simulate(gains[name], **test)
        top.plot(r.t, r.speed[:, 0], color=color, lw=lw, label=label.get(name, name))
        bottom.step(r.t, r.voltage[:, 0], color=color, lw=lw * 0.8, where="post")
    top.axhline(motor.speed, color=style.CURVE, lw=0.8, ls="--")
    for ax in (top, bottom):
        ax.axvline(test["load_at"], color=style.CURVE, lw=0.8, ls=":")
    top.annotate(f"load of {test['load']:g} N·m", (test["load_at"], 1), xytext=(-6, 0), textcoords="offset points",
                 ha="right", fontsize=9, color="#555555")
    top.set_ylabel("speed [rad/s]")
    top.set_ylim(0, motor.speed * 1.15)
    top.legend(loc="lower right")
    top.set_title("Speed step and load, with three sets of gains")
    bottom.set_ylabel("motor voltage [V]")
    bottom.set_ylim(-motor.V_max * 1.15, motor.V_max * 1.15)
    bottom.set_yticks([-24, -12, 0, 12, 24])
    bottom.set_xlabel("time [s]")
    bottom.set_xlim(0, test["T_end"])
    fig.savefig(path)
    plt.close(fig)


def _plot_convergence(results, f_ref, path):
    fig, ax = plt.subplots(figsize=(7.2, 3.5))
    k = np.arange(1, BUDGET + 1)
    for name, res in results.items():
        excess = 100 * (np.array([r.curve for r in res]) / f_ref - 1)
        q25, q50, q75 = np.percentile(excess, [25, 50, 75], axis=0)
        ax.fill_between(k, q25, q75, color=style.COLORS[name], alpha=0.14, lw=0)
        ax.plot(k, q50, color=style.COLORS[name], label=name)
    ax.set_yscale("log")
    ax.set_ylim(0.2, 300)
    ax.set_yticks([1, 10, 100], ["1 %", "10 %", "100 %"])
    ax.set_xlim(1, BUDGET)
    ax.set_xlabel("simulations")
    ax.set_ylabel("ITAE above the reference")
    runs = len(next(iter(results.values())))
    ax.set_title(f"Tuning the motor: median and 25–75 % band over {runs} runs")
    ax.legend(loc="upper right", ncol=3)
    fig.savefig(path)
    plt.close(fig)
