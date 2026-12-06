from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RESULTS = ROOT / "results"
SEED = 0


def run_many(optimizer, problem, runs, **kw):
    # run k uses seed SEED + k for every algorithm,
    # so GWO, PSO and DE start from the same initial positions
    return [optimizer(problem.cost, problem.lb, problem.ub, rng=SEED + k, **kw) for k in range(runs)]


def outdir(*parts):
    path = RESULTS.joinpath(*parts)
    path.mkdir(parents=True, exist_ok=True)
    return path


def mean_std(values, fmt="{:.3f}"):
    values = np.asarray(values, float)
    return f"{fmt.format(values.mean())} ± {fmt.format(values.std(ddof=1))}"


def markdown_table(header, rows):
    lines = ["| " + " | ".join(header) + " |", "|" + "|".join("---" for _ in header) + "|"]
    lines += ["| " + " | ".join(str(c) for c in row) + " |" for row in rows]
    return "\n".join(lines) + "\n"
