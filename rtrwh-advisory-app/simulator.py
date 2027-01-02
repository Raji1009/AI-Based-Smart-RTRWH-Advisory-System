"""Core rooftop rainwater harvesting simulator.

This module implements exactly the monthly water-balance logic used in
``scripts/rtrwh_pipeline.py`` (the research pipeline that generated the
synthetic dataset). It has no web or machine-learning dependencies, so it can
be unit-tested on its own.
"""

from __future__ import annotations

import math
from typing import Any

# Fixed illustrative seasonal profile (Jan..Dec), normalised before use.
P0 = [0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.09, 0.10, 0.16, 0.15, 0.08]
_total = sum(P0)
MONTHLY_SHARES = [p / _total for p in P0]

MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
               "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

RUNOFF_COEFFICIENTS = {"RCC": 0.85, "Tile": 0.75, "Metal": 0.90}
SOIL_CLASSES = ["Sandy", "Loam", "Red Loam", "Gravel", "Clay"]

MONTHLY_LOSS_MM = 2.0            # assumed monthly loss allowance
DEMAND_PER_PERSON_L_PER_DAY = 45.0
DEMAND_PER_GARDEN_M2_L_PER_DAY = 1.2

CANDIDATE_TANKS_L = list(range(500, 20001, 500))
REFERENCE_TANK_L = 20000
TANK_TARGET_FRACTION = 0.90      # smallest tank giving >=90% of reference supply

# Ranges used to generate the synthetic training data. Inputs outside these
# ranges still simulate, but the ML estimates are extrapolations.
TRAINING_RANGES = {
    "roof_area": (40.0, 250.0, "m²"),
    "occupants": (1, 8, "people"),
    "garden_area": (0.0, 100.0, "m²"),
    "annual_rainfall": (450.0, 1200.0, "mm/year"),
    "gw_depth": (1.5, 25.0, "m"),
    "ground_slope": (0.5, 8.0, "%"),
}


def monthly_rainfall(annual_rainfall_mm: float) -> list[float]:
    """Split annual rainfall into 12 months using the fixed seasonal profile."""
    return [annual_rainfall_mm * share for share in MONTHLY_SHARES]


def rainfall_cv(annual_rainfall_mm: float) -> float:
    """Coefficient of variation (population std / mean) of monthly rainfall.

    Matches ``monthly_rain.std(axis=1) / monthly_rain.mean(axis=1)`` in the
    pipeline (NumPy's default population standard deviation).
    """
    months = monthly_rainfall(annual_rainfall_mm)
    mean = sum(months) / len(months)
    if mean == 0:
        return 0.0
    variance = sum((m - mean) ** 2 for m in months) / len(months)
    return math.sqrt(variance) / mean


def monthly_harvest_litres(rain_mm: list[float], roof_area_m2: float,
                           runoff_coeff: float) -> list[float]:
    """Harvest per month: max(rain - 2 mm, 0) * roof area * runoff coefficient.

    1 mm of rain over 1 m² equals 1 litre, so the result is in litres.
    """
    return [max(r - MONTHLY_LOSS_MM, 0.0) * roof_area_m2 * runoff_coeff
            for r in rain_mm]


def monthly_demand_litres(occupants: int, garden_area_m2: float) -> list[float]:
    """Non-potable demand per month.

    Daily demand = 45 L/person/day + 1.2 L/m² of garden/day.
    """
    daily = (DEMAND_PER_PERSON_L_PER_DAY * occupants
             + DEMAND_PER_GARDEN_M2_L_PER_DAY * garden_area_m2)
    return [daily * days for days in DAYS_IN_MONTH]


def water_balance(harvest: list[float], demand: list[float],
                  capacity_l: float) -> tuple[float, float]:
    """Run the 12-month bucket model; return (annual supply, annual overflow)."""
    storage = supplied = overflow = 0.0
    for h, d in zip(harvest, demand):
        available = storage + h
        stored = min(available, capacity_l)
        overflow += max(available - capacity_l, 0.0)
        used = min(stored, d)
        storage = stored - used
        supplied += used
    return supplied, overflow


def monthly_detail(rain_mm: list[float], harvest: list[float],
                   demand: list[float], capacity_l: float) -> list[dict[str, Any]]:
    """Month-by-month rows for the chosen tank size."""
    rows = []
    storage = 0.0
    for i, name in enumerate(MONTH_NAMES):
        available = storage + harvest[i]
        stored = min(available, capacity_l)
        overflow = max(available - capacity_l, 0.0)
        used = min(stored, demand[i])
        storage = stored - used
        rows.append({
            "month": name,
            "days": DAYS_IN_MONTH[i],
            "rain_mm": round(rain_mm[i], 2),
            "harvest_l": round(harvest[i], 2),
            "demand_l": round(demand[i], 2),
            "supplied_l": round(used, 2),
            "overflow_l": round(overflow, 2),
            "end_storage_l": round(storage, 2),
        })
    return rows


def choose_tank(harvest: list[float], demand: list[float]) -> tuple[int, float, float]:
    """Smallest candidate tank giving >=90% of the 20,000 L tank's supply.

    Returns (tank_litres, annual_supply_l, annual_overflow_l).
    """
    reference_supply, _ = water_balance(harvest, demand, REFERENCE_TANK_L)
    for capacity in CANDIDATE_TANKS_L:
        supply, overflow = water_balance(harvest, demand, capacity)
        if supply >= TANK_TARGET_FRACTION * reference_supply:
            return capacity, supply, overflow
    # Unreachable: the 20,000 L candidate always meets its own 90% target.
    supply, overflow = water_balance(harvest, demand, REFERENCE_TANK_L)
    return REFERENCE_TANK_L, supply, overflow


def recharge_pit_assessment(soil_class: str, gw_depth_m: float,
                            ground_slope_pct: float,
                            annual_overflow_l: float) -> dict[str, Any]:
    """Rule-based preliminary recharge-pit screening, with readable reasons.

    Passes only when: soil is not Clay, groundwater depth >= 3 m,
    slope <= 5%, and there is overflow water to recharge.
    """
    checks = [
        {
            "rule": "Soil is not Clay (clay drains too slowly)",
            "passed": soil_class != "Clay",
            "detail": f"Soil class is {soil_class}.",
        },
        {
            "rule": "Groundwater depth is at least 3 m",
            "passed": gw_depth_m >= 3.0,
            "detail": f"Groundwater depth is {gw_depth_m:g} m.",
        },
        {
            "rule": "Ground slope is at most 5%",
            "passed": ground_slope_pct <= 5.0,
            "detail": f"Ground slope is {ground_slope_pct:g}%.",
        },
        {
            "rule": "There is overflow water available to recharge",
            "passed": annual_overflow_l > 0,
            "detail": f"Annual overflow is {annual_overflow_l:,.0f} L.",
        },
    ]
    recommended = all(c["passed"] for c in checks)
    return {
        "recommended": recommended,
        "summary": (
            "Passes the preliminary recharge-pit screening."
            if recommended else
            "Does not pass the preliminary recharge-pit screening."
        ),
        "checks": checks,
    }


def simulate(roof_area: float, roof_material: str, occupants: int,
             garden_area: float, annual_rainfall: float, soil_class: str,
             gw_depth: float, ground_slope: float) -> dict[str, Any]:
    """Run the full advisory simulation for one household."""
    runoff_coeff = RUNOFF_COEFFICIENTS[roof_material]
    rain = monthly_rainfall(annual_rainfall)
    harvest = monthly_harvest_litres(rain, roof_area, runoff_coeff)
    demand = monthly_demand_litres(occupants, garden_area)

    tank_l, supply_l, overflow_l = choose_tank(harvest, demand)
    annual_harvest = sum(harvest)
    annual_demand = sum(demand)
    coverage_pct = (100.0 * supply_l / annual_demand) if annual_demand else 0.0

    return {
        "runoff_coeff": runoff_coeff,
        "annual_harvest_l": round(annual_harvest, 2),
        "annual_demand_l": round(annual_demand, 2),
        "recommended_tank_l": tank_l,
        "annual_supply_l": round(supply_l, 2),
        "annual_overflow_l": round(overflow_l, 2),
        "demand_coverage_pct": round(coverage_pct, 2),
        "monthly": monthly_detail(rain, harvest, demand, tank_l),
        "recharge_pit": recharge_pit_assessment(
            soil_class, gw_depth, ground_slope, overflow_l),
    }


def training_range_warnings(values: dict[str, float]) -> list[str]:
    """Warn (do not fail) when an input is outside the synthetic training range."""
    warnings = []
    labels = {
        "roof_area": "Roof area",
        "occupants": "Occupants",
        "garden_area": "Garden area",
        "annual_rainfall": "Annual rainfall",
        "gw_depth": "Groundwater depth",
        "ground_slope": "Ground slope",
    }
    for field, (low, high, unit) in TRAINING_RANGES.items():
        value = values.get(field)
        if value is None:
            continue
        if value < low or value > high:
            warnings.append(
                f"{labels[field]} ({value:g} {unit}) is outside the range used "
                f"to generate the synthetic training data ({low:g}–{high:g} {unit}). "
                "The simulator result still applies, but the ML estimate is an "
                "extrapolation and should be treated with extra caution."
            )
    return warnings
