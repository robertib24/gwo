import numpy as np

from .common import Result, as_bounds


def perturb_observe(cost, lb, ub, evals=100, step=0.01, rng=None, x0=None, record=False):
    """Fixed-step Perturb & Observe on a single variable (the duty cycle D).

    Each step moves the operating point by `step`; if the power dropped
    (the cost went up), the direction flips. Starts at a random point unless x0 is given.
    """
    rng = np.random.default_rng(rng)
    lb, ub = as_bounds(lb, ub)
    if lb.size != 1:
        raise ValueError("P&O works on a single variable")
    x = rng.uniform(lb, ub) if x0 is None else np.clip(np.atleast_1d(np.asarray(x0, float)), lb, ub)
    f = float(cost(x[None])[0])
    best_x, best_f = x.copy(), f
    trace = [f]
    history = [x[None].copy()] if record else []
    direction = 1.0

    for _ in range(evals - 1):
        x_new = np.clip(x + direction * step, lb, ub)
        f_new = float(cost(x_new[None])[0])
        if f_new >= f:
            direction = -direction
        x, f = x_new, f_new
        trace.append(f)
        if f < best_f:
            best_x, best_f = x.copy(), f
        if record:
            history.append(x[None].copy())

    return Result(best_x, best_f, np.array(trace), history)
