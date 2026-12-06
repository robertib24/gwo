from dataclasses import dataclass, field

import numpy as np


@dataclass
class Result:
    x: np.ndarray
    f: float
    trace: np.ndarray  # cost of every evaluation, in the order they were made
    history: list = field(default_factory=list)  # positions evaluated at each iteration (record=True)
    leaders: list = field(default_factory=list)  # GWO only: [alpha, beta, delta] after each iteration

    @property
    def evals(self):
        return self.trace.size

    @property
    def curve(self):
        return np.minimum.accumulate(self.trace)


def as_bounds(lb, ub):
    lb, ub = np.broadcast_arrays(np.atleast_1d(np.asarray(lb, float)), np.atleast_1d(np.asarray(ub, float)))
    if np.any(lb >= ub):
        raise ValueError("every lower bound must be below its upper bound")
    return lb.copy(), ub.copy()
