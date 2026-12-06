import numpy as np
import pytest

from optim import de, gwo, pso
from problems import FUNCTIONS, benchmark

POPULATION = [gwo, pso, de]


@pytest.mark.parametrize("opt", POPULATION)
def test_finds_sphere_minimum(opt):
    p = benchmark("Sphere", dim=5, shift=0.3)
    r = opt(p.cost, p.lb, p.ub, n_agents=20, iters=400, rng=1)
    assert r.f < 1e-2


@pytest.mark.parametrize("opt", POPULATION)
def test_same_seed_same_run(opt):
    p = benchmark("Rastrigin", dim=4)
    a = opt(p.cost, p.lb, p.ub, n_agents=10, iters=50, rng=3)
    b = opt(p.cost, p.lb, p.ub, n_agents=10, iters=50, rng=3)
    assert np.array_equal(a.trace, b.trace)


@pytest.mark.parametrize("opt", POPULATION)
def test_stays_in_bounds_and_counts_evaluations(opt):
    p = benchmark("Ackley", dim=3, shift=0.9)
    r = opt(p.cost, p.lb, p.ub, n_agents=8, iters=40, rng=0, record=True)
    visited = np.concatenate(r.history)
    assert np.all(visited >= p.lb) and np.all(visited <= p.ub)
    assert r.evals == 8 * 40
    assert r.f == pytest.approx(r.curve[-1])
    assert p.cost(r.x[None])[0] == pytest.approx(r.f)


@pytest.mark.parametrize("name", FUNCTIONS)
def test_shift_moves_the_optimum(name):
    p = benchmark(name, dim=6, shift=0.4)
    assert p.cost(p.x_opt[None])[0] == pytest.approx(0, abs=1e-9)
    assert np.all(np.abs(p.x_opt) < p.ub)


def _moved(p, c):
    return (lambda x: p.cost(x - c)), p.lb + c, p.ub + c


def test_pso_does_not_care_where_the_origin_is():
    p = benchmark("Sphere", dim=3)
    a = pso(p.cost, p.lb, p.ub, 10, 15, rng=2)
    b = pso(*_moved(p, 37.0), 10, 15, rng=2)
    np.testing.assert_allclose(a.trace, b.trace, rtol=1e-6)


def test_gwo_does():
    # same case for GWO: the C·X_p term depends on where the origin is
    p = benchmark("Sphere", dim=3)
    a = gwo(p.cost, p.lb, p.ub, 10, 15, rng=2)
    b = gwo(*_moved(p, 37.0), 10, 15, rng=2)
    assert not np.allclose(a.trace, b.trace, rtol=1e-3)
