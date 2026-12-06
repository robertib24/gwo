from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd

from .problem import Problem

COLUMNS = ["Duty_Cycle", "V_pv_V", "I_pv_A", "P_pv_W"]


@dataclass(frozen=True)
class PVCurve:
    """Steady-state characteristic of the panel + boost converter, one point per duty cycle."""

    D: np.ndarray
    V: np.ndarray
    I: np.ndarray
    P: np.ndarray
    source: str

    @classmethod
    def from_csv(cls, path):
        path = Path(path)
        df = pd.read_csv(path)
        missing = [c for c in COLUMNS if c not in df.columns]
        if missing:
            raise ValueError(f"{path.name}: missing columns {missing}")
        df = df[COLUMNS].dropna().sort_values("Duty_Cycle")
        if df["Duty_Cycle"].duplicated().any():
            raise ValueError(f"{path.name}: repeated Duty_Cycle values")
        if len(df) < 3:
            raise ValueError(f"{path.name}: too few points")
        return cls(*(df[c].to_numpy(float) for c in COLUMNS), source=path.name)

    @property
    def mpp(self):
        k = int(np.argmax(self.P))
        return float(self.D[k]), float(self.P[k])

    def power(self, d):
        # linear interpolation between simulated points, same as the original fitness function
        return np.interp(d, self.D, self.P)

    def problem(self):
        d_opt, p_max = self.mpp
        return Problem(
            name="MPPT",
            cost=lambda x: -self.power(x[..., 0]),
            lb=self.D[:1].copy(),
            ub=self.D[-1:].copy(),
            x_opt=np.array([d_opt]),
            f_opt=-p_max,
        )
