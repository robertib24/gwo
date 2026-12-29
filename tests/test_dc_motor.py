from dataclasses import replace
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from scipy import signal

from experiments.dc_motor import _controllers
from optim import gwo
from problems import DCMotor, step_info

SIMULINK = Path(__file__).resolve().parents[1] / "data" / "dc_motor_simulink.csv"


@pytest.fixture
def motor():
    return DCMotor.from_json()


def _continuous_loop(motor, K, N=None):
    """Closed loop without a voltage limit; N is the bandwidth of the derivative filter (None: ideal)."""
    kp, ki, kd = K
    num, den = motor.transfer_function
    pid = ([kd, kp, ki], [1, 0]) if N is None else ([kp + kd * N, kp * N + ki, ki * N], [1, N, 0])
    num = np.polymul(num, pid[0])
    return num, np.polyadd(np.polymul(den, pid[1]), num)


def test_motor_reproduces_the_published_response(motor):
    # settling time and overshoot printed for these GWO gains in Biomimetics 11(4), 242
    t, y = signal.step(_continuous_loop(motor, (6.8984, 0.5626, 0.9293)), T=np.linspace(0, 1, 20001))
    info = step_info(t, y)
    assert info["settle"] == pytest.approx(0.2052, abs=1e-4)
    assert info["overshoot"] == pytest.approx(1.51, abs=0.005)


def test_simulation_converges_to_the_continuous_loop(motor):
    K = (6.8984, 0.5626, 0.9293)
    fine = replace(motor, V_max=np.inf, Ts=2e-4, Tf=1e-2, T_end=1.0)
    r = fine.simulate(K)
    _, y = signal.step(_continuous_loop(motor, K, 100), T=r.t)
    assert np.abs(r.speed[:, 0] / motor.speed - y).max() < 2e-3


def test_supply_limit_and_settling(motor):
    r = motor.simulate([[9.2, 4.3, 0.64], [20, 20, 20]])
    assert np.abs(r.voltage).max() == motor.V_max
    assert r.speed[-1, 0] == pytest.approx(motor.speed, rel=2e-3)


def test_steady_state_matches_the_equations(motor):
    # at constant speed: Kt i = B w + load and v = R i + Ke w
    load = 0.01
    r = motor.simulate([9.2, 4.3, 0.64], T_end=30, load=load, load_at=0)
    i = (motor.B * motor.speed + load) / motor.Kt
    assert r.current[-1, 0] == pytest.approx(i, rel=1e-6)
    assert r.voltage[-1, 0] == pytest.approx(motor.R * i + motor.Ke * motor.speed, rel=1e-6)


def test_many_controllers_at_once_equal_one_by_one(motor):
    K = np.random.default_rng(0).uniform(0, 20, (6, 3))
    cost = motor.problem().cost
    np.testing.assert_allclose(cost(K), [cost(k[None])[0] for k in K], rtol=1e-12)


def test_unstable_gains_get_a_finite_cost(motor):
    assert np.isfinite(replace(motor, V_max=np.inf, gain_max=1e4).problem().cost(np.full((1, 3), 1e4)))[0]


def test_gwo_beats_hand_tuning(motor):
    p = motor.problem()
    r = gwo(p.cost, p.lb, p.ub, n_agents=20, iters=30, rng=0)
    assert r.f < 0.75 * p.cost(motor.ziegler_nichols()[None])[0]


def test_table_gives_the_time_after_which_the_speed_really_stays(motor):
    K = motor.ziegler_nichols()  # still swinging when the load of the test hits
    settle = _controllers(motor, {"Ziegler–Nichols": K}).settle.iloc[0]
    r = motor.simulate(K, T_end=10)
    off = np.abs(r.speed[:, 0] / motor.speed - 1) > 0.02
    assert not off[r.t >= settle - 1e-9].any() and off[r.t < settle - 1e-9][-1]


@pytest.mark.skipif(not SIMULINK.exists(), reason="run simulink/tune_dc_motor.m in MATLAB first")
def test_simulink_and_python_agree(motor):
    runs = pd.read_csv(SIMULINK)
    for _, run in runs.groupby("Run"):
        first = run.iloc[0]
        loaded = run.Load_Nm.gt(0)
        r = motor.simulate(
            first[["Kp", "Ki", "Kd"]].to_numpy(float),
            T_end=run.Time_s.iloc[-1],
            load=run.Load_Nm.max(),
            load_at=run.Time_s[loaded].min() if loaded.any() else 0.0,
        )
        np.testing.assert_allclose(run.Time_s, r.t, atol=1e-9)
        np.testing.assert_allclose(run.Speed_rad_s, r.speed[:, 0], atol=2e-3)
        np.testing.assert_allclose(run.Current_A, r.current[:, 0], atol=2e-3)
