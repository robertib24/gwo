| Controller | Kp | Ki | Kd | ITAE [10⁻³ s²] | Rise [s] | Settling [s] | Overshoot [%] | Drop under load [rad/s] | Recovery [s] |
|---|---|---|---|---|---|---|---|---|---|
| Ziegler–Nichols | 24.87 | 186.66 | 0.83 | 89.1 | 0.36 | 1.72 | 7.1 | 2.5 | 1.42 |
| Published GWO gains | 6.90 | 0.56 | 0.93 | 95.5 | 0.49 | 1.02 | 0.0 | 3.3 | 0.62 |
| GWO | 12.71 | 7.84 | 0.78 | 60.2 | 0.36 | 0.78 | 0.6 | 3.1 | 0.30 |
| PSO | 13.67 | 7.67 | 0.83 | 60.3 | 0.36 | 0.76 | 0.5 | 3.1 | 0.30 |
| DE | 12.89 | 7.81 | 0.79 | 60.2 | 0.36 | 0.78 | 0.6 | 3.1 | 0.30 |

Step from standstill to 20 rad/s. GWO, PSO and DE: the run with the median cost out of 30. Rise: 10–90 %. Settling (without the load) and recovery (after it): until the speed stays within 2 %. The load, 0.02 N·m at t = 1.5 s, was not part of the tuning.
