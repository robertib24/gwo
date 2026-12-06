| Function | Optimum | GWO | GWO without C | PSO | DE |
|---|---|---|---|---|---|
| Sphere | at origin | **1.7e-27 ± 3.9e-27** | 4.0e+03 ± 1.9e+03 (−) | 2.1e-04 ± 7.7e-04 (−) | 3.4e-01 ± 6.2e-01 (−) |
| Sphere | shifted | 9.8e+02 ± 6.1e+02 | 4.8e+03 ± 1.7e+03 (−) | 8.5e+01 ± 4.6e+02 (+) | **4.0e+01 ± 1.3e+02 (+)** |
| Schwefel 2.22 | at origin | **9.1e-17 ± 6.9e-17** | 3.6e+01 ± 1.2e+01 (−) | 1.7e+00 ± 3.8e+00 (−) | 1.9e-02 ± 3.5e-02 (−) |
| Schwefel 2.22 | shifted | 8.2e+00 ± 3.6e+00 | 3.8e+01 ± 1.5e+01 (−) | 2.8e+00 ± 4.9e+00 (+) | **2.2e-02 ± 8.4e-02 (+)** |
| Rosenbrock | at origin | **2.7e+01 ± 6.9e-01** | 3.0e+06 ± 2.7e+06 (−) | 9.0e+01 ± 1.0e+02 (−) | 2.4e+03 ± 4.6e+03 (−) |
| Rosenbrock | shifted | 5.7e+05 ± 8.1e+05 | 5.0e+06 ± 4.2e+06 (−) | 1.7e+05 ± 9.3e+05 (+) | **2.0e+04 ± 5.4e+04 (+)** |
| Rastrigin | at origin | **3.2e+00 ± 6.1e+00** | 1.3e+02 ± 2.8e+01 (−) | 6.8e+01 ± 1.4e+01 (−) | 1.6e+02 ± 3.8e+01 (−) |
| Rastrigin | shifted | **6.3e+01 ± 1.5e+01** | 1.3e+02 ± 2.5e+01 (−) | 8.2e+01 ± 2.4e+01 (−) | 1.5e+02 ± 3.7e+01 (−) |
| Ackley | at origin | **9.9e-14 ± 1.6e-14** | 1.3e+01 ± 1.8e+00 (−) | 1.5e+00 ± 9.1e-01 (−) | 1.2e+00 ± 7.7e-01 (−) |
| Ackley | shifted | 7.5e+00 ± 2.0e+00 | 1.4e+01 ± 1.9e+00 (−) | 2.0e+00 ± 6.7e-01 (+) | **1.6e+00 ± 7.7e-01 (+)** |
| Griewank | at origin | **4.6e-03 ± 8.2e-03** | 3.7e+01 ± 1.7e+01 (−) | 4.2e-02 ± 5.3e-02 (−) | 1.1e-01 ± 1.2e-01 (−) |
| Griewank | shifted | 9.8e+00 ± 5.5e+00 | 4.4e+01 ± 1.6e+01 (−) | 8.1e-01 ± 4.3e+00 (+) | **5.7e-01 ± 1.4e+00 (+)** |
| **+ / ≈ / −** | vs GWO | — | 0 / 0 / 12 | 5 / 0 / 7 | 5 / 0 / 7 |

Final error f(x) − f*, mean ± standard deviation over 30 runs; D = 30, 30 agents × 500 iterations for all. “Shifted” = optimum moved by 0.5 × the half-width along a fixed random direction. (+) / (−): significantly better / worse than GWO (Mann–Whitney, p < 0.05); (≈): no significant difference. Bold: lowest mean.
