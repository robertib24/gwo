import numpy as np

from .common import Result, as_bounds


def pso(cost, lb, ub, n_agents=30, iters=500, rng=None, w=0.7298, c1=1.49618, c2=1.49618, vmax=0.2, record=False):
    """Global-best PSO with constriction coefficients (Clerc and Kennedy); speed capped at vmax of the range."""
    rng = np.random.default_rng(rng)
    lb, ub = as_bounds(lb, ub)
    vlim = vmax * (ub - lb)
    X = rng.uniform(lb, ub, (n_agents, lb.size))
    V = np.zeros_like(X)
    fx = cost(X)
    best_x, best_f = X.copy(), fx.copy()
    trace = [fx]
    history = [X.copy()] if record else []

    for _ in range(iters - 1):
        g = best_x[np.argmin(best_f)]
        r1, r2 = rng.random((2, *X.shape))
        V = np.clip(w * V + c1 * r1 * (best_x - X) + c2 * r2 * (g - X), -vlim, vlim)
        X = np.clip(X + V, lb, ub)
        fx = cost(X)
        better = fx < best_f
        best_x[better], best_f[better] = X[better], fx[better]
        trace.append(fx)
        if record:
            history.append(X.copy())

    k = np.argmin(best_f)
    return Result(best_x[k].copy(), float(best_f[k]), np.concatenate(trace), history)
