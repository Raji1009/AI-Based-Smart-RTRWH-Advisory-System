# Report vs code corrections

Rerunning `scripts/rtrwh_pipeline.py` (seed 42) regenerates
`data/rtrwh_synthetic_dataset.csv` **byte-identically**, so the dataset and
code agree with each other. The numbers printed in the paper/report are
slightly different — they appear to come from an earlier run. The code values
below are the ones this app (and any corrected report) should use.

## Model results (80:20 holdout, 600 test rows)

### Annual harvest

| Model | Paper R² | Corrected R² | Paper MAE (L) | Corrected MAE (L) | Paper RMSE (L) | Corrected RMSE (L) |
|---|---|---|---|---|---|---|
| Linear Regression | 0.9465 | **0.9454** | 8,233.90 | **9,133.21** | 11,278.10 | **12,281.61** |
| Decision Tree | 0.9782 | **0.9853** | 5,262.32 | **4,840.70** | 7,202.77 | **6,376.59** |
| Random Forest | 0.9953 | **0.9958** | 2,501.55 | **2,543.46** | 3,328.07 | **3,420.96** |
| Gradient Boosting | 0.9934 | **0.9944** | 3,064.01 | **2,988.53** | 3,948.71 | **3,945.86** |

### Tank target

| Model | Paper R² | Corrected R² | Paper MAE (L) | Corrected MAE (L) | Paper RMSE (L) | Corrected RMSE (L) |
|---|---|---|---|---|---|---|
| Linear Regression | 0.6842 | **0.6645** | 1,468.27 | **1,548.70** | 1,934.31 | **1,991.85** |
| Decision Tree | 0.7580 | **0.7594** | 1,258.11 | **1,221.14** | 1,693.09 | **1,686.65** |
| Random Forest | 0.8342 | **0.8425** | 1,050.41 | **991.89** | 1,401.36 | **1,364.64** |
| Gradient Boosting | 0.8040 | **0.8114** | 1,164.78 | **1,153.24** | 1,523.65 | **1,493.51** |

### Random Forest 5-fold cross-validation

| Target | Paper mean R² (SD) | Corrected mean R² (SD) |
|---|---|---|
| Annual harvest | 0.995343 (0.000317) | **0.995396 (0.000334)** |
| Tank target | 0.849936 (0.012174) | **0.850693 (0.010709)** |

The conclusion does not change: Random Forest is still the best of the four
models for both targets. Every place the paper quotes the old numbers
(abstract, results table and text, conclusion, and the R² bar chart) should
be updated to the corrected values.

## Test case TC-SIM-04

- Input: 200 m² Metal roof (runoff 0.90), 1,200 mm annual rainfall,
  2 occupants, 10 m² garden, fixed monthly rainfall profile.
- Report expected: tank capped at 20,000 L. ❌
- Code gives: **tank = 3,000 L** (harvest 211,680 L, demand 37,230 L,
  supply 35,856 L, coverage 96.31%, overflow 175,824 L). ✅

The report expectation was wrong, not the code: demand is small, so a
3,000 L tank already supplies at least 90% of what a 20,000 L tank supplies.
Fix the expected result in the report; do not change the code. This is
covered by `tests/test_app.py::test_tc_sim_04_tank_is_3000_not_20000`.

## Sensitivity analysis

The sensitivity endpoints quoted in the paper (harvest and coverage at the
lowest/highest values) match the code. However, the intermediate report
tank sizes (and the coverage values derived from them) do not — they should
be replaced with the code values below. Base case: 120 m² RCC roof, 700 mm,
4 occupants, 30 m² garden → harvest 68,952 L, tank 5,500 L, coverage 70.18%.

| Factor varied | Values | Corrected tank (L) | Corrected coverage |
|---|---|---|---|
| Roof area | 60 / 90 / 120 / 150 / 180 m² | 4,000 / 5,500 / 5,500 / 6,000 / 6,000 | 40.10% / 58.88% / 70.18% / 79.96% / 83.63% |
| Annual rainfall | 450 / 550 / 700 / 800 / 950 mm | 5,000 / 5,500 / 5,500 / 6,000 / 6,000 | 50.27% / 60.46% / 70.18% / 77.85% / 81.97% |
| Occupants | 1 / 2 / 4 / 6 / 8 | 2,500 / 3,500 / 5,500 / 7,500 / 7,500 | 97.84% / 85.79% / 70.18% / 55.71% / 43.05% |
| Garden area | 0 / 30 / 60 / 90 m² | 5,000 / 5,500 / 6,500 / 7,500 | 78.89% / 70.18% / 65.00% / 59.20% |

## What already matches (no change needed)

- Dataset: 3,000 synthetic scenarios, seed 42, 2,400 train / 600 test,
  1,353 recharge-pit flags.
- Coimbatore-like example: 120 m² RCC, 700 mm, 4 occupants, 30 m² garden →
  harvest 68,952 L, demand 78,840 L, tank 5,500 L, supply 55,330 L,
  coverage 70.18%, overflow 13,622 L.
