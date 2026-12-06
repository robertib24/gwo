import numpy as np

from .common import Result, as_bounds


def de(cost, lb, ub, n_agents=30, iters=500, rng=None, F=0.5, CR=0.9, record=False):
    """Differential Evolution, DE/rand/1/bin. Needs at least 4 agents."""
    if n_agents < 4:
        raise ValueError("DE/rand/1 needs at least 4 agents")
    rng = np.random.default_rng(rng)
    lb, ub = as_bounds(lb, ub)
    n, dim = n_agents, lb.size
    rows = np.arange(n)
    X = rng.uniform(lb, ub, (n, dim))
    fx = cost(X)
    trace = [fx.copy()]  # fx is overwritten in place during selection
    history = [X.copy()] if record else []

    for _ in range(iters - 1):
        keys = rng.random((n, n))
        keys[rows, rows] = np.inf
        r = np.argsort(keys, axis=1)[:, :3]  # three distinct indices, all different from i
        mutant = np.clip(X[r[:, 0]] + F * (X[r[:, 1]] - X[r[:, 2]]), lb, ub)
        cross = rng.random((n, dim)) < CR
        cross[rows, rng.integers(dim, size=n)] = True
        U = np.where(cross, mutant, X)
        fu = cost(U)
        better = fu <= fx
        X[better], fx[better] = U[better], fu[better]
        trace.append(fu)
        if record:
            history.append(U.copy())

    k = np.argmin(fx)
    return Result(X[k].copy(), float(fx[k]), np.concatenate(trace), history)
