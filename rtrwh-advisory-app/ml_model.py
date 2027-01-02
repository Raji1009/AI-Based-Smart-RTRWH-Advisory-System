"""Random Forest surrogate models, trained lazily from the synthetic dataset.

The models learn to approximate the simulator's annual harvest and tank-size
outputs. They are a fast-estimate comparison only — the monthly water-balance
simulator in ``simulator.py`` remains the reference calculation.

Training setup matches ``scripts/rtrwh_pipeline.py`` exactly:
numeric features scaled, categorical features one-hot encoded,
RandomForestRegressor(n_estimators=250, min_samples_leaf=2, random_state=42),
trained on the dataset rows where ``split == 'train'`` (2,400 of 3,000).

Models are cached in memory after first use. No pickle files are written.
"""

from __future__ import annotations

import threading
from pathlib import Path
from typing import Any

import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from simulator import RUNOFF_COEFFICIENTS, rainfall_cv

DATA_PATH = Path(__file__).parent / "data" / "rtrwh_synthetic_dataset.csv"

NUMERIC_FEATURES = ["roof_area", "runoff_coeff", "occupants", "garden_area",
                    "annual_rainfall", "gw_depth", "ground_slope", "rainfall_cv"]
CATEGORICAL_FEATURES = ["roof_material", "soil_class"]
TARGETS = {"annual_harvest_l": "annual_harvest", "tank_l": "tank_target"}

_models: dict[str, Pipeline] | None = None
_lock = threading.Lock()


def _train_models() -> dict[str, Pipeline]:
    df = pd.read_csv(DATA_PATH)
    train = df[df["split"] == "train"]
    features = train[NUMERIC_FEATURES + CATEGORICAL_FEATURES]

    preprocessor = ColumnTransformer([
        ("num", StandardScaler(), NUMERIC_FEATURES),
        ("cat", OneHotEncoder(handle_unknown="ignore"), CATEGORICAL_FEATURES),
    ])

    models = {}
    for output_name, column in TARGETS.items():
        model = Pipeline([
            ("prep", preprocessor),
            ("model", RandomForestRegressor(
                n_estimators=250, min_samples_leaf=2, random_state=42)),
        ])
        model.fit(features, train[column])
        models[output_name] = model
    return models


def get_models() -> dict[str, Pipeline]:
    """Return the trained models, training them on first call."""
    global _models
    if _models is None:
        with _lock:
            if _models is None:
                _models = _train_models()
    return _models


def predict_ml_estimates(roof_area: float, roof_material: str, occupants: int,
                         garden_area: float, annual_rainfall: float,
                         soil_class: str, gw_depth: float,
                         ground_slope: float) -> dict[str, Any]:
    """Random Forest estimates of annual harvest and tank size for one household."""
    row = pd.DataFrame([{
        "roof_area": roof_area,
        "runoff_coeff": RUNOFF_COEFFICIENTS[roof_material],
        "occupants": occupants,
        "garden_area": garden_area,
        "annual_rainfall": annual_rainfall,
        "gw_depth": gw_depth,
        "ground_slope": ground_slope,
        "rainfall_cv": rainfall_cv(annual_rainfall),
        "roof_material": roof_material,
        "soil_class": soil_class,
    }])[NUMERIC_FEATURES + CATEGORICAL_FEATURES]

    models = get_models()
    return {
        "model": "Random Forest (250 trees, trained on 2,400 synthetic scenarios)",
        "annual_harvest_l": round(float(models["annual_harvest_l"].predict(row)[0]), 2),
        "tank_l": round(float(models["tank_l"].predict(row)[0]), 2),
        "note": ("ML estimates that approximate the simulator. The simulator "
                 "values are the reference calculation."),
    }
