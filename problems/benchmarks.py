import numpy as np

from .problem import Problem


def sphere(x):
    return np.sum(x**2, axis=-1)


def schwefel_2_22(x):
    a = np.abs(x)
    return a.sum(axis=-1) + a.prod(axis=-1)


def rosenbrock(x):
    return np.sum(100 * (x[..., 1:] - x[..., :-1] ** 2) ** 2 + (x[..., :-1] - 1) ** 2, axis=-1)


def rastrigin(x):
    return np.sum(x**2 - 10 * np.cos(2 * np.pi * x) + 10, axis=-1)


def ackley(x):
    d = x.shape[-1]
    return (
        -20 * np.exp(-0.2 * np.sqrt(np.sum(x**2, axis=-1) / d))
        - np.exp(np.sum(np.cos(2 * np.pi * x), axis=-1) / d)
        + 20
        + np.e
    )


def griewank(x):
    i = np.sqrt(np.arange(1, x.shape[-1] + 1))
    return 1 + np.sum(x**2, axis=-1) / 4000 - np.prod(np.cos(x / i), axis=-1)


# name -> (function, half-width of the domain, optimum coordinate when not shifted)
# these are F1, F2, F5, F9, F10 and F11 from the original GWO paper
FUNCTIONS = {
    "Sphere": (sphere, 100.0, 0.0),
    "Schwefel 2.22": (schwefel_2_22, 10.0, 0.0),
    "Rosenbrock": (rosenbrock, 30.0, 1.0),
    "Rastrigin": (rastrigin, 5.12, 0.0),
    "Ackley": (ackley, 32.0, 0.0),
    "Griewank": (griewank, 600.0, 0.0),
}


def benchmark(name, dim=30, shift=0.0, seed=7):
    """`name` on [-h, h]^dim with the optimum moved by shift * h along a fixed random direction.

    shift = 0 gives the classic function; the seed fixes the direction, so every
    algorithm gets exactly the same problem.
    """
    f, half, x0 = FUNCTIONS[name]
    o = shift * half * np.random.default_rng(seed).uniform(-1, 1, dim)
    return Problem(
        name=name,
        cost=lambda x: f(x - o),
        lb=np.full(dim, -half),
        ub=np.full(dim, half),
        x_opt=x0 + o,
    )
