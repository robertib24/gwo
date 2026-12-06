from functools import partial

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from matplotlib.ticker import MultipleLocator

from optim import de, gwo, perturb_observe, pso
from problems import Problem

from . import style
from .common import SEED, markdown_table, mean_std, run_many

N_AGENTS, ITERS = 5, 20
BUDGET = N_AGENTS * ITERS
STEP = 0.02
T_EVAL = 0.035  # s; the Simulink script treats the converter as settled after 35 ms

ALGORITHMS = {
    "GWO": partial(gwo, n_agents=N_AGENTS, iters=ITERS),
    "PSO": partial(pso, n_agents=N_AGENTS, iters=ITERS),
    "DE": partial(de, n_agents=N_AGENTS, iters=ITERS),
    "P&O": partial(perturb_observe, evals=BUDGET, step=STEP),
}


def run(curve, out, runs=30):
    style.apply()
    problem = curve.problem()
    _, p_max = curve.mpp
    results = {name: run_many(alg, problem, runs) for name, alg in ALGORITHMS.items()}
    stats = {name: metrics(res, p_max) for name, res in results.items()}

    pd.concat(stats, names=["algorithm", "run"]).to_csv(out / "runs.csv", float_format="%.6g")
    (out / "table.md").write_text(_table(stats, p_max, runs, curve.source), encoding="utf-8")
    (out / "origin_shift.md").write_text(_origin_table(curve, runs), encoding="utf-8")

    typical = {name: _typical_run(name, problem, stats[name]) for name in ALGORITHMS}
    _plot_sampling(curve, typical, out / "sampling.png")
    _plot_convergence(curve, results, out / "convergence.png")
    _plot_power(curve, typical, stats, out / "power_trace.png")
    return stats


def metrics(results, p_max):
    rows = []
    for r in results:
        power = -r.trace
        hit = np.flatnonzero(np.maximum.accumulate(power) >= 0.99 * p_max)
        rows.append(
            {
                "P": -r.f,
                "gap": p_max + r.f,
                "D": r.x[0],
                "n99": hit[0] + 1 if hit.size else np.nan,
                "eta": power.mean() / p_max,
            }
        )
    return pd.DataFrame(rows)


def _label(name):
    if name == "P&O":
        return f"P&O, step ΔD = {STEP}"
    return f"{name}, {N_AGENTS} agents × {ITERS} iterations"


def _table(stats, p_max, runs, source):
    header = [
        "Method",
        "P found [W]",
        "P_max − P [W]",
        "Runs above 99 % of P_max",
        "Evaluations to 99 % (median)",
        f"η over {BUDGET} evaluations [%]",
    ]
    rows = [
        [
            _label(name),
            mean_std(s.P),
            mean_std(s.gap),
            f"{(s.P >= 0.99 * p_max).sum()}/{runs}",
            f"{np.nanmedian(s.n99):g}",
            mean_std(100 * s.eta, "{:.1f}"),
        ]
        for name, s in stats.items()
    ]
    note = (
        f"\nData: {source}. Mean ± standard deviation over {runs} runs. Every method gets {BUDGET} evaluations, "
        f"about {BUDGET * T_EVAL:.1f} s if one evaluation lasts as long as the simulation lets the converter "
        f"settle ({T_EVAL * 1000:.0f} ms). η = energy extracted during that time divided by the energy at P_max. "
        "GWO, PSO and DE start from the same initial positions; P&O starts from a random D.\n"
    )
    return markdown_table(header, rows) + note


def _origin_table(curve, runs):
    # same physical problem; only the origin of the axis the optimizer sees is moved
    base = curve.problem()
    d_opt, p_max = curve.mpp
    frames = [
        (0.0, "as in the CSV"),
        (float((base.lb[0] + base.ub[0]) / 2), "middle of the range"),
        (d_opt, "right at the optimum"),
    ]
    rows = []
    for c, label in frames:
        moved = Problem("MPPT", lambda u, c=c: base.cost(u + c), base.lb - c, base.ub - c, base.x_opt - c, base.f_opt)
        cells = [f"D = {c:.2f} ({label})"]
        for name in ("GWO", "PSO"):
            s = metrics(run_many(ALGORITHMS[name], moved, runs), p_max)
            cells += [mean_std(s.gap, "{:.4f}"), mean_std(100 * s.eta, "{:.1f}")]
        rows.append(cells)
    header = ["Origin of the axis", "GWO: P_max − P [W]", "GWO: η [%]", "PSO: P_max − P [W]", "PSO: η [%]"]
    note = (
        f"\nThe optimizer works on u = D − c instead of D; the power is the same. Same {runs} runs "
        "and same seeds in every row.\n"
    )
    return markdown_table(header, rows) + note


def _typical_run(name, problem, s):
    # the run whose η is closest to the median, repeated with position history
    k = int((s.eta - s.eta.median()).abs().idxmin())
    return ALGORITHMS[name](problem.cost, problem.lb, problem.ub, rng=SEED + k, record=True)


def _positions(run):
    return np.concatenate([h[:, 0] for h in run.history])


def _plot_sampling(curve, typical, path):
    d_opt, p_max = curve.mpp
    fig, axes = plt.subplots(
        3, 1, figsize=(7.2, 7.6), sharex=True, gridspec_kw={"height_ratios": [1.15, 1, 1], "hspace": 0.16}
    )
    ax = axes[0]
    ax.plot(curve.D, curve.P, color=style.CURVE, lw=1.3)
    ax.plot(curve.D, curve.P, "o", ms=2.6, color=style.CURVE)
    ax.plot(d_opt, p_max, "*", ms=12, color=style.ROLES["α"], zorder=5)
    ax.annotate(f"MPP: D = {d_opt:.2f}, P = {p_max:.1f} W", (d_opt, p_max), xytext=(10, 7),
                textcoords="offset points", fontsize=9)
    ax.set_ylabel("P [W]")
    ax.set_ylim(0, p_max * 1.2)
    ax.set_title("GWO explores the whole range; P&O climbs straight to the MPP and then oscillates around it")

    run = typical["GWO"]
    D = _positions(run)
    k = np.arange(1, D.size + 1)
    ax = axes[1]
    ax.scatter(D, k, c=(k - 1) // N_AGENTS, cmap="Blues", vmin=-6, vmax=ITERS, s=16, edgecolors="none", zorder=3)
    alpha_d = np.array([lead[0, 0] for lead in run.leaders])
    edges = np.arange(ITERS + 1) * N_AGENTS + 0.5
    steps = np.column_stack([edges[:-1], edges[1:]]).ravel()
    ax.plot(np.repeat(alpha_d, 2), steps, color=style.ROLES["α"], lw=1.2, zorder=4)
    ax.text(0.98, 0.07, f"GWO, {N_AGENTS} wolves: measured points; red line = α",
            transform=ax.transAxes, ha="right", fontsize=9)
    ax.set_ylabel("evaluation")

    D = _positions(typical["P&O"])
    ax = axes[2]
    ax.plot(D, np.arange(1, D.size + 1), color=style.COLORS["P&O"], lw=1.0, marker="o", ms=2.6)
    ax.text(0.98, 0.07, f"P&O, fixed step ΔD = {STEP}", transform=ax.transAxes, ha="right", fontsize=9)
    ax.set_ylabel("evaluation")
    ax.set_xlabel("duty cycle D")

    for ax in axes[1:]:
        ax.set_ylim(BUDGET + 3, -2)
        ax.yaxis.set_major_locator(MultipleLocator(25))
    for ax in axes:
        ax.axvline(d_opt, color=style.ROLES["α"], lw=0.8, ls="--", alpha=0.6, zorder=1)
        ax.set_xlim(curve.D[0] - 0.02, curve.D[-1] + 0.02)
    fig.savefig(path)
    plt.close(fig)


def _plot_convergence(curve, results, path):
    _, p_max = curve.mpp
    fig, ax = plt.subplots(figsize=(7.2, 3.7))
    k = np.arange(1, BUDGET + 1)
    for name, res in results.items():
        best = np.array([np.maximum.accumulate(-r.trace) for r in res])
        q25, q50, q75 = np.percentile(best, [25, 50, 75], axis=0)
        ax.fill_between(k, q25, q75, color=style.COLORS[name], alpha=0.14, lw=0)
        ax.plot(k, q50, color=style.COLORS[name], label=name)
    ax.axhline(p_max, color=style.CURVE, lw=0.8, ls="--")
    ax.axhline(0.99 * p_max, color=style.MUTED, lw=0.8, ls=":")
    ax.text(BUDGET, p_max + 0.3, "P_max", ha="right", va="bottom", fontsize=8.5, color=style.CURVE)
    ax.text(BUDGET, 0.99 * p_max - 0.3, "99 %", ha="right", va="top", fontsize=8.5, color=style.MUTED)
    ax.set_ylim(p_max - 14, p_max + 2.5)
    ax.set_xlim(1, BUDGET)
    ax.set_xlabel(f"evaluations (each ≈ {T_EVAL * 1000:.0f} ms of converter operation)")
    ax.set_ylabel("best power found [W]")
    runs = len(next(iter(results.values())))
    ax.set_title(f"Convergence: median and 25–75 % band over {runs} runs")
    ax.legend(loc="lower right", ncol=4, bbox_to_anchor=(1.0, 0.04))
    fig.savefig(path)
    plt.close(fig)


def _plot_power(curve, typical, stats, path):
    _, p_max = curve.mpp
    names = list(typical)
    fig, axes = plt.subplots(len(names), 1, figsize=(7.2, 1.5 * len(names) + 0.9), sharex=True, sharey=True)
    fig.subplots_adjust(top=0.9, hspace=0.55)
    k = np.arange(1, BUDGET + 1)
    runs = len(stats[names[0]])
    for ax, name in zip(axes, names):
        power = -typical[name].trace
        color = style.COLORS[name]
        ax.fill_between(k, power, p_max, color=color, alpha=0.12, lw=0, step="mid")
        ax.plot(k, power, color=color, lw=1.0, drawstyle="steps-mid")
        ax.axhline(p_max, color=style.CURVE, lw=0.7, ls="--")
        ax.text(0.0, 1.04, name, transform=ax.transAxes, fontsize=9.5, fontweight="semibold", color=color)
        ax.text(1.0, 1.04, f"η = {100 * stats[name].eta.mean():.1f} %, mean over {runs} runs",
                transform=ax.transAxes, ha="right", fontsize=9)
        ax.set_ylim(0, p_max * 1.08)
        ax.yaxis.set_major_locator(MultipleLocator(50))
    axes[len(names) // 2].set_ylabel("extracted power [W]")
    axes[-1].set_xlabel("evaluation")
    axes[-1].set_xlim(0.5, BUDGET + 0.5)
    fig.text(0.125, 0.965, "Power delivered while searching, one typical run", fontsize=10.5, fontweight="semibold")
    fig.text(0.125, 0.94, "The shaded area between the curve and P_max is the energy lost while the method searches.",
             fontsize=9, color="#555555")
    fig.savefig(path)
    plt.close(fig)
