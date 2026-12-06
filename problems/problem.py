from dataclasses import dataclass
from typing import Callable

import numpy as np


@dataclass(frozen=True)
class Problem:
    name: str
    cost: Callable[[np.ndarray], np.ndarray]  # (n, dim) -> (n,), to be minimized
    lb: np.ndarray
    ub: np.ndarray
    x_opt: np.ndarray
    f_opt: float = 0.0

    @property
    def dim(self):
        return self.lb.size
