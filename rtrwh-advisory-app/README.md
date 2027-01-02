# AI-Based Smart Advisory System for Rooftop Rainwater Harvesting

A small Flask web application that helps a household answer three questions:

1. **How much rainwater can my roof collect in a year?**
2. **What tank size do I need?**
3. **Is my site suitable for considering a recharge pit?**

It combines a transparent month-by-month **water-balance simulator** with a
**Random Forest** machine-learning model trained on 3,000 synthetic household
scenarios. The simulator is the reference calculation; the ML model is shown
beside it as a fast estimate that approximates the simulator.

> **Preliminary advisory only.** The data is synthetic (computer-generated),
> not measured from real houses, and the output is not a construction design.
> See [Limitations](#limitations).

## How to run locally

Requires Python 3.9+.

```bash
cd rtrwh-advisory-app
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

Then open <http://127.0.0.1:5000> in your browser. The form starts with the
paper's hypothetical Coimbatore-like example house — press **Calculate** to
see its result, then change the values to your own house.

The first calculation takes a few seconds because the Random Forest models
train on first use (from `data/rtrwh_synthetic_dataset.csv`) and are then
cached in memory. No model files are saved to disk.

Run the tests with:

```bash
pip install pytest
python -m pytest tests/ -q
```

## Inputs

| Input | Meaning |
|---|---|
| PIN code (optional) | Label only for now — see [Future work](#future-work-pin-code-and-live-data) |
| Roof area (m²) | Area of roof that drains to the tank |
| Roof material | RCC (runoff 0.85), Tile (0.75), or Metal (0.90) |
| Occupants | Number of people in the house |
| Garden area (m²) | Garden watered from the tank |
| Annual rainfall (mm/year) | Entered manually for now |
| Soil class | Sandy, Loam, Red Loam, Gravel, or Clay |
| Groundwater depth (m) | Depth to groundwater below the surface |
| Ground slope (%) | Slope of the site |

Inputs outside the ranges used to generate the synthetic training data
(roof 40–250 m², occupants 1–8, garden 0–100 m², rainfall 450–1,200 mm,
groundwater 1.5–25 m, slope 0.5–8%) still simulate, but the app warns that
the ML estimate is an extrapolation.

## Outputs

- **Annual harvest** (litres/year), **recommended tank size** (the smallest
  tank from 500–20,000 L, in 500 L steps, that supplies at least 90% of what
  a 20,000 L tank supplies), **demand coverage** (% of non-potable demand
  met), and **annual overflow**.
- **Recharge-pit screening** with a pass/fail reason for each rule: soil is
  not Clay, groundwater depth ≥ 3 m, slope ≤ 5%, and overflow > 0.
- **Month-by-month table**: rain, harvest, demand, supplied, overflow, and
  end-of-month storage.
- **ML estimate vs simulator** comparison for harvest and tank size.

There is also a JSON API: `POST /api/predict` with the input fields above as
JSON returns the same results (HTTP 400 with per-field errors if invalid).

## How it works

- Monthly rainfall = annual rainfall × a fixed seasonal profile
  (Jan–Dec shares 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.09, 0.10,
  0.16, 0.15, 0.08, normalised).
- Monthly harvest = `max(rain − 2 mm, 0) × roof area × runoff coefficient`
  (1 mm over 1 m² = 1 litre).
- Daily non-potable demand = `45 L/person + 1.2 L/m² of garden`.
- A 12-month bucket model tracks tank storage, supply, and overflow for each
  candidate tank size.
- The Random Forest models (250 trees) are trained on the 2,400 training
  rows of `data/rtrwh_synthetic_dataset.csv` to predict the simulator's
  annual harvest and tank target from the household/site inputs.

`scripts/rtrwh_pipeline.py` is the original research pipeline that generated
the dataset and evaluated four regression models. Rerunning it regenerates
the dataset byte-identically (seed 42).

## Corrected model results

Holdout results (600 test scenarios) from rerunning the pipeline. These
correct slightly different numbers printed in the paper/report — see
[`docs/CORRECTIONS.md`](docs/CORRECTIONS.md) for the full comparison.

| Target | Model | R² | MAE (L) | RMSE (L) |
|---|---|---|---|---|
| Annual Harvest | Linear Regression | 0.9454 | 9,133.21 | 12,281.61 |
| Annual Harvest | Decision Tree | 0.9853 | 4,840.70 | 6,376.59 |
| Annual Harvest | **Random Forest** | **0.9958** | **2,543.46** | **3,420.96** |
| Annual Harvest | Gradient Boosting | 0.9944 | 2,988.53 | 3,945.86 |
| Tank Target | Linear Regression | 0.6645 | 1,548.70 | 1,991.85 |
| Tank Target | Decision Tree | 0.7594 | 1,221.14 | 1,686.65 |
| Tank Target | **Random Forest** | **0.8425** | **991.89** | **1,364.64** |
| Tank Target | Gradient Boosting | 0.8114 | 1,153.24 | 1,493.51 |

Random Forest 5-fold cross-validation R²: annual harvest 0.995396
(SD 0.000334), tank target 0.850693 (SD 0.010709).

Example (hypothetical Coimbatore-like house: 120 m² RCC roof, 700 mm rain,
4 occupants, 30 m² garden): harvest 68,952 L/year, demand 78,840 L/year,
recommended tank 5,500 L, supply 55,330 L/year (70.18% coverage),
overflow 13,622 L/year, recharge-pit screening passes (Loam soil,
groundwater 4.5 m, slope 2%).

## Limitations

- **Synthetic data only.** All 3,000 training scenarios were generated from
  stated assumptions; no household survey or field measurements were used.
  Model scores show how well ML approximates the simulator, not accuracy at
  real houses.
- **Monthly, simplified simulation.** Daily storm intensity, evaporation,
  leakage, water-quality rejection, pump limits, roof condition, plumbing
  layout, and changing household use are not modelled. The 2 mm monthly loss
  and demand coefficients (45 L/person/day, 1.2 L/m²/day) are assumptions.
- **Tank rule is study-specific.** "Smallest tank giving ≥90% of a 20,000 L
  tank's supply" is this project's definition, not a design standard.
- **Recharge-pit result is a screening heuristic**, not a geotechnical or
  hydrogeological assessment, and not a construction recommendation.
- **No live location data yet** (next section), and no cost estimate.

## Future work: PIN code and live data

The intended product flow is: enter a 6-digit PIN code, confirm the area,
and automatically fetch local environmental data. That integration is
**not built yet** — the PIN field is currently a label, and rainfall/site
values are entered manually. Planned data sources:

- **PIN code → district/state:** India Post All India PIN Code Directory
  (data.gov.in).
- **Rainfall:** IMD 0.25° daily gridded rainfall dataset.
- **Groundwater level:** Central Ground Water Board (CGWB) monitoring data.
- **Soil:** SoilGrids 2.0 (250 m resolution).

These are area-level sources suitable for preliminary screening, not
plot-level measurement; a measured well depth from the householder should
override the regional groundwater value. Before real-world use, the model
also needs measured household/site data and validation against real
installations.

## Project structure

```
app.py                     Flask app: GET / and POST /api/predict
simulator.py               Monthly water-balance simulator + pit screening
ml_model.py                Random Forest surrogates (trained lazily, in memory)
templates/index.html       Single-page UI
static/style.css           Styles (no external CDN)
static/app.js              Form handling and result rendering
data/rtrwh_synthetic_dataset.csv   3,000 synthetic scenarios (seed 42)
scripts/rtrwh_pipeline.py  Original research pipeline (dataset + evaluation)
docs/CORRECTIONS.md        Paper/report values vs corrected code values
tests/test_app.py          Pytest suite
requirements.txt
```
