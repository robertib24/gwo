# Data

| File | What it is |
|---|---|
| `generate_dataset.m` | MATLAB script that runs the Simulink model `solar_Panel_all` (36-cell panel + boost converter, 1000 W/m²) once per duty cycle and averages V, I and P over steady state (t ≥ 35 ms). Writes `pv_dataset.csv`. |
| `pv_dataset.csv` | Output of the script: `Duty_Cycle, V_pv_V, I_pv_A, P_pv_W`, 41 points for D = 0.05 … 0.85. **Not in the repo yet; copy it here.** |
| `pv_dataset_digitized.csv` | Stand-in used until `pv_dataset.csv` is added. The 41 points were read off the P(D), P–V and I–V plots made by the script, by locating the centre of every marker. P is within about ±0.1 W of the plotted values; V and I are less precise (about ±0.05 V and ±0.01 A). |
| `dc_motor.json` | Everything that defines the motor problem: constants, supply, controller, speed step, load. Read by `problems/dc_motor.py` and by the scripts in `simulink/`, so a different motor only needs a change here. |
| `dc_motor_simulink.csv` | Written by `simulink/tune_dc_motor.m`: speed, voltage and current for three sets of gains, with the load, every 0.02 s. `tests/test_dc_motor.py` compares it with the Python model. |

`run_all.py` uses `pv_dataset.csv` when it exists and falls back to the digitized file otherwise. Any other CSV with the same four columns (for example a partial-shading case) can be run with `python run_all.py --data data/<file>.csv`; its results go to `results/mppt/<file>/`.
