"""Flask web application: AI-Based Smart Advisory System for Rooftop
Rainwater Harvesting.

Run locally:
    pip install -r requirements.txt
    python app.py
Then open http://127.0.0.1:5000

Routes:
    GET  /              single-page form + results UI
    POST /api/predict   JSON prediction (simulator + Random Forest estimates)

Note: the PIN code field is a label only. Live PIN-code lookup and live
IMD rainfall / CGWB groundwater / SoilGrids soil data are NOT integrated
yet — rainfall and site values are entered manually. See README.md.
"""

from __future__ import annotations

import os
import re
from typing import Any

from flask import Flask, jsonify, render_template, request

from ml_model import predict_ml_estimates
from simulator import RUNOFF_COEFFICIENTS, SOIL_CLASSES, simulate, training_range_warnings

app = Flask(__name__)

PIN_NOTE = ("PIN code is recorded as a label only. Live PIN-code lookup and "
            "live IMD rainfall, CGWB groundwater and SoilGrids soil data are "
            "not integrated yet, so rainfall and site values are entered "
            "manually.")

DISCLAIMER = ("Preliminary advisory only. Results come from a simplified monthly "
              "water-balance simulation and ML models trained on synthetic "
              "(computer-generated) data, not field measurements. This is not "
              "a construction design — confirm roof structure, plumbing, "
              "water quality, soil infiltration and local rules with a "
              "qualified professional before installing anything.")

# Corrected model results: rerunning scripts/rtrwh_pipeline.py on the
# 3,000-row synthetic dataset (seed 42), 80:20 holdout split.
# The paper/report printed slightly different (stale) numbers — see
# docs/CORRECTIONS.md.
MODEL_RESULTS = [
    {"target": "Annual Harvest", "model": "Linear Regression",
     "r2": 0.9454, "mae_l": 9133.21, "rmse_l": 12281.61},
    {"target": "Annual Harvest", "model": "Decision Tree",
     "r2": 0.9853, "mae_l": 4840.70, "rmse_l": 6376.59},
    {"target": "Annual Harvest", "model": "Random Forest",
     "r2": 0.9958, "mae_l": 2543.46, "rmse_l": 3420.96},
    {"target": "Annual Harvest", "model": "Gradient Boosting",
     "r2": 0.9944, "mae_l": 2988.53, "rmse_l": 3945.86},
    {"target": "Tank Target", "model": "Linear Regression",
     "r2": 0.6645, "mae_l": 1548.70, "rmse_l": 1991.85},
    {"target": "Tank Target", "model": "Decision Tree",
     "r2": 0.7594, "mae_l": 1221.14, "rmse_l": 1686.65},
    {"target": "Tank Target", "model": "Random Forest",
     "r2": 0.8425, "mae_l": 991.89, "rmse_l": 1364.64},
    {"target": "Tank Target", "model": "Gradient Boosting",
     "r2": 0.8114, "mae_l": 1153.24, "rmse_l": 1493.51},
]
RF_CROSS_VALIDATION = (
    "Random Forest 5-fold cross-validation R²: annual harvest 0.995396 "
    "(SD 0.000334), tank target 0.850693 (SD 0.010709)."
)

# field -> (label, minimum, maximum, must_be_integer)
NUMERIC_FIELDS = {
    "roof_area": ("Roof area (m²)", 0.0001, 10000.0, False),
    "occupants": ("Occupants", 1, 100, True),
    "garden_area": ("Garden area (m²)", 0.0, 10000.0, False),
    "annual_rainfall": ("Annual rainfall (mm/year)", 0.0, 20000.0, False),
    "gw_depth": ("Groundwater depth (m)", 0.0, 500.0, False),
    "ground_slope": ("Ground slope (%)", 0.0, 100.0, False),
}


def validate_payload(data: Any) -> tuple[dict[str, Any], dict[str, str]]:
    """Validate the JSON payload. Returns (clean_values, errors)."""
    values: dict[str, Any] = {}
    errors: dict[str, str] = {}

    if not isinstance(data, dict):
        return {}, {"body": "Request body must be a JSON object."}

    pin = data.get("pin_code")
    if pin is None or (isinstance(pin, str) and pin.strip() == ""):
        values["pin_code"] = None
    elif isinstance(pin, str) and re.fullmatch(r"\d{6}", pin.strip()):
        values["pin_code"] = pin.strip()
    else:
        errors["pin_code"] = "PIN code must be exactly 6 digits, or left blank."

    for field, (label, minimum, maximum, integer) in NUMERIC_FIELDS.items():
        raw = data.get(field)
        if raw is None or (isinstance(raw, str) and raw.strip() == ""):
            errors[field] = f"{label} is required."
            continue
        try:
            number = float(raw)
        except (TypeError, ValueError):
            errors[field] = f"{label} must be a number."
            continue
        if integer and not number.is_integer():
            errors[field] = f"{label} must be a whole number."
            continue
        if number < minimum or number > maximum:
            errors[field] = f"{label} must be between {minimum:g} and {maximum:g}."
            continue
        values[field] = int(number) if integer else number

    material = data.get("roof_material")
    if material in RUNOFF_COEFFICIENTS:
        values["roof_material"] = material
    else:
        errors["roof_material"] = (
            "Roof material must be one of: " + ", ".join(RUNOFF_COEFFICIENTS) + ".")

    soil = data.get("soil_class")
    if soil in SOIL_CLASSES:
        values["soil_class"] = soil
    else:
        errors["soil_class"] = (
            "Soil class must be one of: " + ", ".join(SOIL_CLASSES) + ".")

    return values, errors


@app.get("/")
def index():
    return render_template(
        "index.html",
        roof_materials=list(RUNOFF_COEFFICIENTS),
        soil_classes=SOIL_CLASSES,
        model_results=MODEL_RESULTS,
        rf_cross_validation=RF_CROSS_VALIDATION,
        pin_note=PIN_NOTE,
        disclaimer=DISCLAIMER,
    )


@app.post("/api/predict")
def predict():
    values, errors = validate_payload(request.get_json(silent=True))
    if errors:
        return jsonify({"errors": errors}), 400

    simulator_result = simulate(
        roof_area=values["roof_area"],
        roof_material=values["roof_material"],
        occupants=values["occupants"],
        garden_area=values["garden_area"],
        annual_rainfall=values["annual_rainfall"],
        soil_class=values["soil_class"],
        gw_depth=values["gw_depth"],
        ground_slope=values["ground_slope"],
    )
    ml_estimates = predict_ml_estimates(
        roof_area=values["roof_area"],
        roof_material=values["roof_material"],
        occupants=values["occupants"],
        garden_area=values["garden_area"],
        annual_rainfall=values["annual_rainfall"],
        soil_class=values["soil_class"],
        gw_depth=values["gw_depth"],
        ground_slope=values["ground_slope"],
    )

    return jsonify({
        "inputs": values,
        "pin_note": PIN_NOTE,
        "warnings": training_range_warnings(values),
        "simulator": simulator_result,
        "ml_estimates": ml_estimates,
        "disclaimer": DISCLAIMER,
    })


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000,
            debug=os.environ.get("FLASK_DEBUG") == "1")
