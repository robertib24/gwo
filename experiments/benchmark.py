from functools import partial

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from scipy.stats import mannwhitneyu

from optim import de, gwo, pso
from problems import FUNCTIONS, benchmark

from . import style
from .common import SEED, markdown_table, run_many

DIM, N_AGENTS, ITERS = 30, 30, 500
TABLE_SHIFT = 0.5
SWEEP = [0.0, 1e-4, 1e-3, 1e-2, 1e-1, 0.5]
SWEEP_FUNCTIONS = ["Sphere", "Rastrigin"]
FLOOR = 1e-32  # errors below this are drawn at the floor (a log axis has no zero)

# Mirjalili et al. (2014), Table 5: mean GWO error over 30 runs, D = 30 (F1, F2, F5, F9, F10, F11)
PAPER = {
    "Sphere": 6.59e-28,
    "Schwefel 2.22": 7.18e-17,
    "Rosenbrock": 26.81258,
    "Rastrigin": 0.310521,
    "Ackley": 1.06e-13,
    "Griewank": 0.004485,
}

ALGORITHMS = {
    "GWO": partial(gwo, n_agents=N_AGENTS, iters=ITERS),
    "GWO without C": partial(gwo, n_agents=N_AGENTS, iters=ITERS, use_c=False),
    "PSO": partial(pso, n_agents=N_AGENTS, iters=ITERS),
    "DE": partial(de, n_agents=N_AGENTS, iters=ITERS),
}


def run(out, runs=30):
    style.apply()
    cache = {}

    def errors(name, shift, alg):
        key = (name, shift, alg)
        if key not in cache:
            problem = benchmark(name, DIM, shift)
            cache[key] = np.array([r.f - problem.f_opt for r in run_many(ALGORITHMS[alg], problem, runs)])
        return cache[key]

    (out / "validation.md").write_text(_validation(errors, runs), encoding="utf-8")
    text, records = _table(errors, runs)
    (out / "table.md").write_text(text, encoding="utf-8")
    pd.DataFrame(records).to_csv(out / "table.csv", index=False, float_format="%.6g")
    _plot_sweep(errors, out / "shift_sweep.png")
    _plot_spread(out / "pack_spread.png", runs=min(runs, 10))


def _validation(errors, runs):
    rows = []
    for name, ref in PAPER.items():
        e = errors(name, 0.0, "GWO")
        rows.append([name, f"{ref:.2e}", f"{e.mean():.2e}", f"{np.median(e):.2e}"])
    note = (
        f"\nGWO with {N_AGENTS} wolves × {ITERS} iterations, D = {DIM}, {runs} runs, optimum at the origin. "
        "“Paper” column: Mirjalili et al. (2014), Table 5.\n"
    )
    return markdown_table(["Function", "Paper (mean)", "Here (mean)", "Here (median)"], rows) + note


def _versus(e, ref):
    # two-sided Mann-Whitney (Wilcoxon rank-sum) test against GWO, alpha = 0.05
    if np.unique(np.concatenate([e, ref])).size == 1:
        return "≈"
    p = mannwhitneyu(e, ref, alternative="two-sided").pvalue
    if p >= 0.05:
        return "≈"
    return "+" if np.median(e) < np.median(ref) else "−"


def _table(errors, runs):
    header = ["Function", "Optimum"] + list(ALGORITHMS)
    rows, records = [], []
    score = {alg: {"+": 0, "≈": 0, "−": 0} for alg in ALGORITHMS if alg != "GWO"}
    for name in FUNCTIONS:
        for shift in (0.0, TABLE_SHIFT):
            errs = {alg: errors(name, shift, alg) for alg in ALGORITHMS}
            best = min(errs, key=lambda a: errs[a].mean())
            cells = [name, "at origin" if shift == 0 else "shifted"]
            for alg, e in errs.items():
                cell = f"{e.mean():.1e} ± {e.std(ddof=1):.1e}"
                if alg != "GWO":
                    mark = _versus(e, errs["GWO"])
                    score[alg][mark] += 1
                    cell += f" ({mark})"
                cells.append(f"**{cell}**" if alg == best else cell)
                records.append(
                    {
                        "function": name,
                        "shift": shift,
                        "algorithm": alg,
                        "mean": e.mean(),
                        "std": e.std(ddof=1),
                        "median": np.median(e),
                        "min": e.min(),
                        "max": e.max(),
                    }
                )
            rows.append(cells)
    totals = [f"{s['+']} / {s['≈']} / {s['−']}" for s in score.values()]
    rows.append(["**+ / ≈ / −**", "vs GWO", "—"] + totals)
    note = (
        f"\nFinal error f(x) − f*, mean ± standard deviation over {runs} runs; D = {DIM}, "
        f"{N_AGENTS} agents × {ITERS} iterations for all. “Shifted” = optimum moved by "
        f"{TABLE_SHIFT} × the half-width along a fixed random direction. (+) / (−): significantly better / "
        "worse than GWO (Mann–Whitney, p < 0.05); (≈): no significant difference. Bold: lowest mean.\n"
    )
    return markdown_table(header, rows) + note, records


def _plot_sweep(errors, path):
    fig, axes = plt.subplots(1, len(SWEEP_FUNCTIONS), figsize=(7.4, 3.4))
    x = np.array(SWEEP)
    rows = []
    for ax, name in zip(axes, SWEEP_FUNCTIONS):
        for alg in ALGORITHMS:
            e = np.array([np.maximum(errors(name, s, alg), FLOOR) for s in SWEEP])
            q25, q50, q75 = np.percentile(e, [25, 50, 75], axis=1)
            rows += [
                {"function": name, "shift": s, "algorithm": alg, "q25": a, "median": b, "q75": c}
                for s, a, b, c in zip(SWEEP, q25, q50, q75)
            ]
            ax.fill_between(x, q25, q75, color=style.COLORS[alg], alpha=0.13, lw=0)
            ls = "--" if alg == "GWO without C" else "-"
            ax.plot(x, q50, color=style.COLORS[alg], marker="o", ms=3.5, ls=ls, label=alg)
        ax.set_xscale("symlog", linthresh=1e-4, linscale=0.6)
        ax.set_yscale("log")
        ax.set_xticks(SWEEP)
        ax.set_xticklabels(["0", "10⁻⁴", "10⁻³", "10⁻²", "10⁻¹", "0.5"])
        ax.set_xlim(-2e-5, 0.7)
        ax.set_title(f"{name}, {DIM} dimensions")
        ax.set_xlabel("optimum shift (fraction of half-width)")
        ax.minorticks_off()
    axes[0].set_ylabel("final error (median, 25–75 %)")
    axes[0].legend(loc="lower right", fontsize=8.5)
    fig.suptitle(
        "GWO is excellent only when the optimum sits at the origin; PSO and DE do not care where it is",
        x=0.06,
        ha="left",
        fontsize=10.5,
        fontweight="semibold",
    )
    fig.tight_layout(rect=(0, 0, 1, 0.95))
    fig.savefig(path)
    plt.close(fig)
    pd.DataFrame(rows).to_csv(path.with_suffix(".csv"), index=False, float_format="%.6g")


def _spread(problem, use_c, runs):
    curves, errors = [], []
    for k in range(runs):
        r = gwo(problem.cost, problem.lb, problem.ub, N_AGENTS, ITERS, rng=SEED + k, use_c=use_c, record=True)
        curves.append([np.linalg.norm(h - lead[0], axis=1).mean() for h, lead in zip(r.history, r.leaders)])
        errors.append(r.f - problem.f_opt)
    return np.median(curves, axis=0), np.median(errors)


def _plot_spread(path, runs):
    origin, shifted = benchmark("Sphere", DIM, 0.0), benchmark("Sphere", DIM, TABLE_SHIFT)
    lines = [
        ("GWO, optimum at origin", _spread(origin, True, runs), style.COLORS["GWO"], "-"),
        ("GWO, optimum shifted", _spread(shifted, True, runs), style.COLORS["PSO"], "-"),
        ("GWO without C, optimum shifted", _spread(shifted, False, runs), style.COLORS["GWO without C"], "--"),
    ]
    fig, ax = plt.subplots(figsize=(7.2, 3.6))
    t = np.arange(ITERS)
    for label, (y, err), color, ls in lines:
        ax.plot(t, np.maximum(y, FLOOR), color=color, ls=ls, label=f"{label}: final error {err:.0e}")
    ax.set_yscale("log")
    ax.set_xlim(0, ITERS)
    ax.set_xlabel("iteration")
    ax.set_ylabel("mean distance of the wolves to α")
    ax.set_title(f"How spread out the pack is (Sphere, {DIM} dimensions, median over {runs} runs)")
    ax.legend(loc="upper right", bbox_to_anchor=(1.0, 0.84))
    fig.savefig(path)
    plt.close(fig)
