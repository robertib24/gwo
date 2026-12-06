"""Fit a single-diode model of the 36-cell panel to the simulated I-V points.

The app uses these parameters to draw the panel under partial shade: two strings
of 18 cells, each with a bypass diode, and the converter represented by the input
resistance R_in(D) = V/I it showed in the Simulink run. Prints the parameters as JSON.

    python app/fit_panel.py [path/to/pv_dataset.csv]
"""

import json
import sys
from pathlib import Path

import numpy as np
from scipy.optimize import brentq, least_squares

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from problems import PVCurve  # noqa: E402

CELLS = 36
VT = 0.025693  # thermal voltage at 25 °C [V]
V_BYPASS = 0.5  # forward drop of a bypass diode [V]


def fit(curve):
    V, I = curve.V, curve.I

    def residual(p):
        iph, log_i0, n, rs, log_rsh = p
        u = V + I * rs
        return iph - np.exp(log_i0) * np.expm1(u / (n * CELLS * VT)) - u / np.exp(log_rsh) - I

    start = [I.max(), np.log(1e-7), 1.2, 0.2, np.log(200.0)]
    bounds = ([0, np.log(1e-14), 0.8, 0.0, np.log(5.0)], [12, np.log(1e-3), 2.5, 2.0, np.log(1e5)])
    p = least_squares(residual, start, bounds=bounds, x_scale="jac").x
    return {"Iph": p[0], "I0": float(np.exp(p[1])), "n": p[2], "Rs": p[3], "Rsh": float(np.exp(p[4]))}


def string_voltage(m, current, g):
    # one 18-cell string at irradiance g (W/m²) carrying `current`; the bypass diode clamps it
    a = m["n"] * CELLS / 2 * VT
    rs, rsh, iph = m["Rs"] / 2, m["Rsh"] / 2, m["Iph"] * g / 1000
    f = lambda u: iph - current - m["I0"] * np.expm1(u / a) - u / rsh  # noqa: E731
    u = brentq(f, -rsh * (current + 1), 40 * a)
    return max(u - current * rs, -V_BYPASS)


def power_curve(m, curve, g_a=1000.0, g_b=1000.0, d=None):
    d = curve.D if d is None else d
    r_in = np.exp(np.interp(d, curve.D, np.log(curve.V / curve.I)))
    i_max = m["Iph"] * max(g_a, g_b) / 1000 + 0.5
    p = []
    for r in r_in:
        h = lambda i: string_voltage(m, i, g_a) + string_voltage(m, i, g_b) - i * r  # noqa: E731
        i = brentq(h, 0.0, i_max)
        p.append(i * i * r)
    return np.array(p)


def main():
    root = Path(__file__).resolve().parents[1] / "data"
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else (
        root / "pv_dataset.csv" if (root / "pv_dataset.csv").exists() else root / "pv_dataset_digitized.csv"
    )
    curve = PVCurve.from_csv(path)
    m = fit(curve)
    err = power_curve(m, curve) - curve.P
    print(json.dumps({k: float(f"{v:.6g}") for k, v in m.items()}))
    print(f"{path.name}: P(D) error at 1000 W/m², RMS {np.sqrt(np.mean(err**2)):.2f} W, max {np.abs(err).max():.2f} W",
          file=sys.stderr)


if __name__ == "__main__":
    main()
