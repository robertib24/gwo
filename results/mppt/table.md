| Method | P found [W] | P_max − P [W] | Runs above 99 % of P_max | Evaluations to 99 % (median) | η over 100 evaluations [%] |
|---|---|---|---|---|---|
| GWO, 5 agents × 20 iterations | 121.629 ± 0.009 | 0.011 ± 0.009 | 30/30 | 7 | 91.6 ± 1.7 |
| PSO, 5 agents × 20 iterations | 121.633 ± 0.007 | 0.007 ± 0.007 | 30/30 | 7.5 | 93.6 ± 1.9 |
| DE, 5 agents × 20 iterations | 121.078 ± 3.045 | 0.562 ± 3.045 | 29/30 | 10 | 93.5 ± 3.1 |
| P&O, step ΔD = 0.02 | 121.553 ± 0.056 | 0.087 ± 0.056 | 30/30 | 12.5 | 94.9 ± 4.9 |

Data: pv_dataset_digitized.csv. Mean ± standard deviation over 30 runs. Every method gets 100 evaluations, about 3.5 s if one evaluation lasts as long as the simulation lets the converter settle (35 ms). η = energy extracted during that time divided by the energy at P_max. GWO, PSO and DE start from the same initial positions; P&O starts from a random D.
