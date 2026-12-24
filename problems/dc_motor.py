import json
from collections import namedtuple
from dataclasses import dataclass, field
from functools import cached_property
from pathlib import Path

import numpy as np
from scipy.linalg import expm

from .problem import Problem

SETUP = Path(__file__).resolve().parents[1] / "data" / "dc_motor.json"

Response = namedtuple("Response", "t speed voltage current")  # arrays: t (steps,), the rest (steps, n)


@dataclass(frozen=True)
class DCMotor:
    """DC motor with a digital PID speed controller; same loop as simulink/build_dc_motor.m.

    The controller holds its voltage between two samples, so the motor equations can be
    solved exactly from one sample to the next. No solver step to choose, no solver error.
    """

    R: float  # armature resistance [ohm]
    L: float  # armature inductance [H]
    J: float  # inertia of the shaft [kg m²]
    B: float  # viscous friction [N m s/rad]
    Kt: float  # torque constant [N m/A]
    Ke: float  # back-EMF constant [V s/rad]
    V_max: float  # the supply gives at most ±V_max [V]
    Ts: float  # controller sample time [s]
    Tf: float  # time constant of the derivative filter [s]
    speed: float  # size of the speed step [rad/s]
    T_end: float  # length of one evaluation [s]
    gain_min: float = 0.001
    gain_max: float = 20.0
    load_test: dict = field(default_factory=dict)  # load torque [N m], when it hits [s], length [s]

    @classmethod
    def from_json(cls, path=SETUP):
        s = json.loads(Path(path).read_text(encoding="utf-8"))
        return cls(**s["motor"], **s["supply"], **s["controller"], **s["task"], load_test=s["load_test"])

    @property
    def transfer_function(self):
        """Speed over voltage, as (numerator, denominator) in descending powers of s."""
        return [self.Kt], [self.L * self.J, self.L * self.B + self.R * self.J, self.R * self.B + self.Kt * self.Ke]

    @cached_property
    def discrete(self):
        # state [i, w], inputs [v, load torque]; exact when both inputs are constant over Ts
        M = np.zeros((4, 4))
        M[:2] = [
            [-self.R / self.L, -self.Ke / self.L, 1 / self.L, 0],
            [self.Kt / self.J, -self.B / self.J, 0, -1 / self.J],
        ]
        E = expm(M * self.Ts)
        return E[:2, :2], E[:2, 2:]

    def simulate(self, K, T_end=None, load=0.0, load_at=0.0):
        """Speed step from standstill for n controllers at once; K is (n, 3): Kp, Ki, Kd."""
        Kp, Ki, Kd = np.atleast_2d(np.asarray(K, float)).T
        A, G = self.discrete
        t = np.arange(round((T_end or self.T_end) / self.Ts) + 1) * self.Ts
        out = np.empty((3, t.size, Kp.size))
        i, w, integral, deriv, e_old = np.zeros((5, Kp.size))
        with np.errstate(over="ignore", invalid="ignore"):  # unstable gains run off to inf
            for k in range(t.size):
                e = self.speed - w
                deriv = (self.Tf * deriv + Kd * (e - e_old)) / (self.Tf + self.Ts)
                u = Kp * e + integral + deriv
                v = np.minimum(np.maximum(u, -self.V_max), self.V_max)
                # anti-windup: the integral waits while the supply is at its limit
                hold = (u != v) & (u * e > 0)
                integral = integral + np.where(hold, 0.0, Ki * self.Ts * e)
                e_old = e
                out[:, k] = w, v, i
                torque = load if t[k] >= load_at - 1e-9 else 0.0
                i, w = (
                    A[0, 0] * i + A[0, 1] * w + G[0, 0] * v + G[0, 1] * torque,
                    A[1, 0] * i + A[1, 1] * w + G[1, 0] * v + G[1, 1] * torque,
                )
        return Response(t, *out)

    def itae(self, r):
        """Integral of time x |error|, with the error as a fraction of the speed step [s²]."""
        J = (r.t[:, None] * np.abs(1 - r.speed / self.speed)).sum(axis=0) * self.Ts
        return np.where(np.isfinite(J), J, 1e6)

    def problem(self):
        return Problem(
            name="DC motor",
            cost=lambda K: self.itae(self.simulate(K)),
            lb=np.full(3, float(self.gain_min)),
            ub=np.full(3, float(self.gain_max)),
            x_opt=np.full(3, np.nan),  # no closed form; experiments/dc_motor.py finds a reference
        )

    def ziegler_nichols(self):
        """Classic hand tuning: raise Kp until the loop just keeps oscillating, then scale."""
        A, G = self.discrete
        poles = lambda k: np.linalg.eigvals(A - k * np.outer(G[:, 0], [0, 1]))  # noqa: E731
        lo, hi = 0.0, 1.0
        while np.abs(poles(hi)).max() < 1:
            hi *= 2
        for _ in range(60):
            mid = (lo + hi) / 2
            lo, hi = (mid, hi) if np.abs(poles(mid)).max() < 1 else (lo, mid)
        T_u = 2 * np.pi * self.Ts / np.abs(np.angle(poles(lo))).max()
        return np.array([0.6 * lo, 1.2 * lo / T_u, 0.075 * lo * T_u])


def step_info(t, y):
    """Rise time (10-90 %), settling time (2 % band) and overshoot [%] of one step response to 1."""
    top = np.argmax(y >= 0.9) if np.any(y >= 0.9) else None
    rise = np.nan
    if top is not None:
        cross = lambda level: np.interp(level, *_edge(t, y, level))  # noqa: E731
        rise = cross(0.9) - cross(0.1)
    outside = np.flatnonzero(np.abs(y - 1) > 0.02)
    settle = np.nan if outside.size and outside[-1] == y.size - 1 else t[outside[-1] + 1] if outside.size else 0.0
    return {"rise": float(rise), "settle": float(settle), "overshoot": float(100 * max(y.max() - 1, 0))}


def _edge(t, y, level):
    k = int(np.argmax(y >= level))
    return (y[k - 1 : k + 1], t[k - 1 : k + 1]) if k else (y[:1], t[:1])
