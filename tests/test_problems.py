from pathlib import Path

import numpy as np
import pytest

from optim import perturb_observe
from problems import PVCurve

DATA = Path(__file__).resolve().parents[1] / "data"


@pytest.fixture
def curve():
    real = DATA / "pv_dataset.csv"
    return PVCurve.from_csv(real if real.exists() else DATA / "pv_dataset_digitized.csv")


def test_power_passes_through_simulated_points(curve):
    assert np.allclose(curve.power(curve.D), curve.P)


def test_mpp_is_the_highest_point(curve):
    d, p = curve.mpp
    assert p == curve.P.max()
    assert curve.D[0] < d < curve.D[-1]


def test_problem_cost_is_minus_power(curve):
    pr = curve.problem()
    assert pr.cost(pr.x_opt[None])[0] == pytest.approx(pr.f_opt)
    assert pr.lb[0] == curve.D[0] and pr.ub[0] == curve.D[-1]


def test_rejects_csv_without_power(tmp_path):
    f = tmp_path / "no_power.csv"
    f.write_text("Duty_Cycle,V_pv_V,I_pv_A\n0.1,20,4\n0.2,19,5\n0.3,18,6\n")
    with pytest.raises(ValueError, match="P_pv_W"):
        PVCurve.from_csv(f)


@pytest.mark.parametrize("x0", [0.05, 0.85])
def test_perturb_observe_climbs_to_the_mpp(curve, x0):
    pr = curve.problem()
    r = perturb_observe(pr.cost, pr.lb, pr.ub, evals=120, step=0.01, x0=x0)
    assert -r.f > 0.99 * curve.mpp[1]
