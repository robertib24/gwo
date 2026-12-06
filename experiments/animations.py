import matplotlib.pyplot as plt
import numpy as np
from matplotlib import animation

from optim import gwo
from problems import benchmark

from . import style

LEADERS = ("α", "β", "δ")


def _schedule(iters, tween, hold, start=8, end=18):
    # (iteration, fraction of the move toward it): wolves glide between positions, then pause
    frames = [(0, 1.0)] * start
    for t in range(1, iters):
        frames += [(t, s) for s in np.linspace(0, 1, tween + 1)[1:]] + [(t, 1.0)] * hold
    return frames + [(iters - 1, 1.0)] * end


def _dot(ax, color, size):
    return ax.scatter([], [], s=size, color=color, edgecolors="white", linewidths=0.8, zorder=4)


def _save(anim, path, fps):
    anim.save(path.with_suffix(".gif"), writer=animation.PillowWriter(fps=fps))
    if animation.writers.is_available("ffmpeg"):
        anim.save(path.with_suffix(".mp4"), writer=animation.FFMpegWriter(fps=fps, bitrate=1800), dpi=160)


def mppt(curve, path, n_agents=5, iters=20, seed=3, fps=12):
    style.apply()
    problem = curve.problem()
    run = gwo(problem.cost, problem.lb, problem.ub, n_agents, iters, rng=seed, record=True)
    d_opt, p_max = curve.mpp
    X = np.array([h[:, 0] for h in run.history])
    L = np.array([lead[:, 0] for lead in run.leaders])
    best = np.maximum.accumulate(-run.trace)
    frames = _schedule(iters, tween=4, hold=3)

    fig = plt.figure(figsize=(8.4, 3.9), dpi=100)
    gs = fig.add_gridspec(1, 2, width_ratios=[2.15, 1], wspace=0.3, left=0.07, right=0.98, bottom=0.14, top=0.83)
    ax, ax2 = fig.add_subplot(gs[0]), fig.add_subplot(gs[1])

    ax.plot(curve.D, curve.P, color=style.CURVE, lw=1.3, zorder=1)
    ax.axvline(d_opt, color=style.ROLES["α"], lw=0.8, ls="--", alpha=0.5, zorder=0)
    ax.set_xlim(curve.D[0] - 0.02, curve.D[-1] + 0.02)
    ax.set_ylim(0, p_max * 1.3)
    ax.set_xlabel("duty cycle D")
    ax.set_ylabel("P [W]")
    trail = ax.scatter([], [], s=12, color="#d2d2d2", edgecolors="none", zorder=2)
    wolves = ax.scatter([], [], s=46, color=style.ROLES["ω"], edgecolors="white", linewidths=0.6, zorder=3)
    marks = [_dot(ax, style.ROLES[r], 80) for r in LEADERS]
    # letters fanned out sideways so they stay readable when the leaders bunch up
    tags = [
        ax.annotate(r, (0, 0), xytext=(dx, 9), textcoords="offset points", ha="center", va="bottom",
                    fontsize=12, fontweight="bold", color=style.ROLES[r])
        for r, dx in zip(LEADERS, (0, -11, 11))
    ]
    for r in LEADERS:
        ax.scatter([], [], s=50, color=style.ROLES[r], label=r)
    ax.scatter([], [], s=40, color=style.ROLES["ω"], label="pack")
    ax.scatter([], [], s=12, color="#d2d2d2", label="already measured")
    ax.legend(loc="upper right", ncol=5, fontsize=8.5, handletextpad=0.2, columnspacing=0.9, bbox_to_anchor=(1.0, 1.0))

    budget = n_agents * iters
    ax2.axhline(p_max, color=style.CURVE, lw=0.8, ls="--")
    ax2.set_xlim(0, budget)
    ax2.set_ylim(p_max - 25, p_max + 3)
    ax2.set_xlabel("evaluations")
    ax2.set_ylabel("best P found [W]")
    (line,) = ax2.plot([], [], color=style.COLORS["GWO"])
    title = fig.text(0.07, 0.93, "", fontsize=11, fontweight="semibold")
    sub = fig.text(0.07, 0.885, "", fontsize=9.5, color="#555555")

    def draw(i):
        t, s = frames[i]
        arrived = s == 1.0
        pos = X[t] if t == 0 else (1 - s) * X[t - 1] + s * X[t]
        lead = L[t] if arrived else L[t - 1]
        seen = (t + 1) * n_agents if arrived else t * n_agents
        trail.set_offsets(np.c_[X[: seen // n_agents].ravel(), -run.trace[:seen]] if seen else np.empty((0, 2)))
        wolves.set_offsets(np.c_[pos, curve.power(pos)])
        for m, tag, d in zip(marks, tags, lead):
            m.set_offsets([[d, curve.power(d)]])
            tag.xy = (d, curve.power(d))
        line.set_data(np.arange(1, seen + 1), best[:seen])
        a = 2 * (1 - (t - 1) / iters) if t else 2.0
        title.set_text(f"GWO on the panel characteristic · iteration {t + 1}/{iters}")
        sub.set_text(
            f"a = {a:.2f}   ·   α: D = {lead[0]:.3f}, P = {curve.power(lead[0]):.2f} W"
            f"   ·   MPP: D = {d_opt:.2f}, P = {p_max:.2f} W"
        )
        return [trail, wolves, line, title, sub, *marks, *tags]

    anim = animation.FuncAnimation(fig, draw, frames=len(frames), blit=False)
    _save(anim, path, fps)
    plt.close(fig)


def pack_2d(path, n_agents=20, iters=50, seed=4, shift=0.45, fps=12):
    # seed 4: over 40 seeds, its final errors are the closest to the median of both cases
    style.apply()
    cases = [
        ("optimum at the origin", benchmark("Rastrigin", 2, 0.0)),
        ("optimum shifted", benchmark("Rastrigin", 2, shift)),
    ]
    runs = [gwo(p.cost, p.lb, p.ub, n_agents, iters, rng=seed, record=True) for _, p in cases]
    frames = _schedule(iters, tween=2, hold=1, start=6, end=18)

    fig, axes = plt.subplots(1, 2, figsize=(8.0, 4.7), dpi=100)
    fig.subplots_adjust(left=0.04, right=0.98, bottom=0.09, top=0.8, wspace=0.08)
    artists = []
    for ax, (label, p), run in zip(axes, cases, runs):
        g = np.linspace(p.lb[0], p.ub[0], 300)
        X1, X2 = np.meshgrid(g, g)
        Z = np.log1p(p.cost(np.stack([X1, X2], axis=-1)))
        ax.contourf(X1, X2, Z, levels=10, cmap="Blues", alpha=0.45)
        ax.plot(*p.x_opt, marker="x", ms=9, mew=2, color=style.CURVE, zorder=5)
        ax.set_xlim(g[0], g[-1])
        ax.set_ylim(g[0], g[-1])
        ax.set_xticks([])
        ax.set_yticks([])
        ax.grid(False)
        for side in ("top", "right", "bottom", "left"):
            ax.spines[side].set_visible(True)
        ax.set_title(label, loc="center")
        wolves = ax.scatter([], [], s=26, color=style.ROLES["ω"], edgecolors="white", linewidths=0.5, zorder=3)
        marks = [_dot(ax, style.ROLES[r], 60) for r in LEADERS]
        err = ax.text(0.5, -0.06, "", transform=ax.transAxes, ha="center", va="top", fontsize=9.5)
        artists.append((p, run, wolves, marks, err))
    title = "Same pack, same seed: only the position of the optimum differs"
    fig.text(0.04, 0.945, title, fontsize=11, fontweight="semibold")
    head = fig.text(0.04, 0.9, "", fontsize=9.5, color="#555555")

    def draw(i):
        t, s = frames[i]
        arrived = s == 1.0
        out = [head]
        for p, run, wolves, marks, err in artists:
            pos = run.history[t] if t == 0 else (1 - s) * run.history[t - 1] + s * run.history[t]
            lead = run.leaders[t] if arrived else run.leaders[t - 1]
            wolves.set_offsets(pos)
            for m, x in zip(marks, lead):
                m.set_offsets([x])
            err.set_text(f"error of α: {float(p.cost(lead[:1])[0]):.1e}")
            out += [wolves, err, *marks]
        a = 2 * (1 - (t - 1) / iters) if t else 2.0
        head.set_text(f"Rastrigin 2D, {n_agents} wolves · iteration {t + 1}/{iters} · a = {a:.2f} · × = optimum")
        return out

    anim = animation.FuncAnimation(fig, draw, frames=len(frames), blit=False)
    _save(anim, path, fps)
    plt.close(fig)
