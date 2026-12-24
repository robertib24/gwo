"""Rebuild every result: python run_all.py [--quick] [--data file.csv] [--only mppt|benchmark|motor|animations]"""

import argparse
import time

from experiments import animations, benchmark, dc_motor, mppt
from experiments.common import ROOT, outdir
from problems import PVCurve


def default_data():
    real = ROOT / "data" / "pv_dataset.csv"
    if real.exists():
        return real
    print("Note: data/pv_dataset.csv is missing; using data/pv_dataset_digitized.csv (values read off the plot).")
    return ROOT / "data" / "pv_dataset_digitized.csv"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", help="CSV with Duty_Cycle, V_pv_V, I_pv_A, P_pv_W (default data/pv_dataset.csv)")
    parser.add_argument("--runs", type=int, default=30, help="independent runs per algorithm (default 30)")
    parser.add_argument("--quick", action="store_true", help="5 runs and no animations, for a fast check")
    parser.add_argument("--only", choices=["mppt", "benchmark", "motor", "animations"], action="append")
    args = parser.parse_args()

    runs = 5 if args.quick else args.runs
    parts = args.only or ["mppt", "benchmark", "motor"] + ([] if args.quick else ["animations"])
    curve = PVCurve.from_csv(args.data or default_data())
    # the default dataset writes to results/mppt/; any other --data file gets its own subfolder
    tag = curve.source.removesuffix(".csv") if args.data else ""
    d_opt, p_max = curve.mpp
    print(f"Data: {curve.source}, {curve.D.size} points, MPP at D = {d_opt:.2f}, P = {p_max:.2f} W")

    started = time.time()
    if "mppt" in parts:
        out = outdir("mppt", tag)
        mppt.run(curve, out, runs)
        print(f"  MPPT done ({time.time() - started:.0f} s) -> {out.relative_to(ROOT)}")
    if "benchmark" in parts:
        out = outdir("benchmark")
        benchmark.run(out, runs)
        print(f"  benchmark done ({time.time() - started:.0f} s) -> {out.relative_to(ROOT)}")
    if "motor" in parts:
        out = outdir("dc_motor")
        dc_motor.run(out, runs)
        print(f"  DC motor done ({time.time() - started:.0f} s) -> {out.relative_to(ROOT)}")
    if "animations" in parts:
        out = outdir("animations")
        animations.mppt(curve, out / ("gwo_mppt" + (f"_{tag}" if tag else "")))
        animations.pack_2d(out / "gwo_2d")
        print(f"  animations done ({time.time() - started:.0f} s) -> {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
