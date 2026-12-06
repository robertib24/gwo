import numpy as np

from .common import Result, as_bounds


def gwo(cost, lb, ub, n_agents=30, iters=500, rng=None, use_c=True, record=False):
    """Grey Wolf Optimizer (Mirjalili et al., 2014), minimization.

    `cost` takes an (n_agents, dim) array and returns n_agents values.
    Total evaluations: n_agents * iters. use_c=False fixes C = 1 (the ablation in the bias study).
    """
    if n_agents < 3:
        raise ValueError("GWO needs at least 3 wolves")
    rng = np.random.default_rng(rng)
    lb, ub = as_bounds(lb, ub)
    X = rng.uniform(lb, ub, (n_agents, lb.size))
    fx = cost(X)
    trace = [fx]
    first = np.argsort(fx)[:3]
    lead_x, lead_f = X[first].copy(), fx[first].copy()
    history = [X.copy()] if record else []
    leaders = [lead_x.copy()] if record else []

    for t in range(iters - 1):
        a = 2 * (1 - t / iters)
        X_sum = np.zeros_like(X)
        for p in lead_x:
            A = a * (2 * rng.random(X.shape) - 1)
            C = 2 * rng.random(X.shape) if use_c else 1.0
            X_sum += p - A * np.abs(C * p - X)
        X = np.clip(X_sum / 3, lb, ub)
        fx = cost(X)
        trace.append(fx)
        _update_leaders(lead_x, lead_f, X, fx)
        if record:
            history.append(X.copy())
            leaders.append(lead_x.copy())

    return Result(lead_x[0].copy(), float(lead_f[0]), np.concatenate(trace), history, leaders)


def _update_leaders(lead_x, lead_f, X, fx):
    # same rule as the authors' reference code (GWO.m): wolves are checked one by one,
    # and a new alpha does not push the old alpha down to beta
    for x, f in zip(X, fx):
        if f < lead_f[0]:
            lead_x[0], lead_f[0] = x, f
        if lead_f[0] < f < lead_f[1]:
            lead_x[1], lead_f[1] = x, f
        if lead_f[0] < f and lead_f[1] < f < lead_f[2]:
            lead_x[2], lead_f[2] = x, f
