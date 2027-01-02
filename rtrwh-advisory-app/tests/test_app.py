"""Tests for the simulator, recharge-pit rule, and API validation."""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import app  # noqa: E402
from simulator import recharge_pit_assessment, simulate  # noqa: E402

COIMBATORE = {
    "roof_area": 120,
    "roof_material": "RCC",
    "occupants": 4,
    "garden_area": 30,
    "annual_rainfall": 700,
    "soil_class": "Loam",
    "gw_depth": 4.5,
    "ground_slope": 2,
}


def test_coimbatore_case_exact_values():
    result = simulate(**COIMBATORE)
    assert result["annual_harvest_l"] == 68952
    assert result["annual_demand_l"] == 78840
    assert result["recommended_tank_l"] == 5500
    assert result["annual_supply_l"] == 55330
    assert result["demand_coverage_pct"] == 70.18
    assert result["annual_overflow_l"] == 13622
    assert result["recharge_pit"]["recommended"] is True
    assert len(result["monthly"]) == 12


def test_tc_sim_04_tank_is_3000_not_20000():
    # Report test case TC-SIM-04 originally expected the tank to cap at
    # 20,000 L. The code gives 3,000 L: demand is small (2 people, 10 m²
    # garden), so a small tank already reaches 90% of the reference supply.
    result = simulate(
        roof_area=200, roof_material="Metal", occupants=2, garden_area=10,
        annual_rainfall=1200, soil_class="Loam", gw_depth=4.5, ground_slope=2,
    )
    assert result["recommended_tank_l"] == 3000


def test_recharge_pit_passes_when_all_rules_pass():
    pit = recharge_pit_assessment("Loam", 4.5, 2.0, 13622)
    assert pit["recommended"] is True
    assert all(check["passed"] for check in pit["checks"])


@pytest.mark.parametrize("soil,gw,slope,overflow", [
    ("Clay", 6.0, 1.5, 5000),    # clay soil
    ("Loam", 1.8, 2.0, 5000),    # groundwater too shallow
    ("Loam", 4.5, 6.0, 5000),    # slope too steep
    ("Loam", 4.5, 2.0, 0),       # no overflow to recharge
])
def test_recharge_pit_fails_when_any_rule_fails(soil, gw, slope, overflow):
    pit = recharge_pit_assessment(soil, gw, slope, overflow)
    assert pit["recommended"] is False
    assert any(not check["passed"] for check in pit["checks"])


@pytest.fixture()
def client():
    app.config.update(TESTING=True)
    return app.test_client()


def test_home_page_loads(client):
    response = client.get("/")
    assert response.status_code == 200
    assert b"Rainwater Harvesting Advisory" in response.data


def test_api_predict_coimbatore(client):
    response = client.post("/api/predict", json=COIMBATORE)
    assert response.status_code == 200
    data = response.get_json()
    sim = data["simulator"]
    assert sim["annual_harvest_l"] == 68952
    assert sim["recommended_tank_l"] == 5500
    assert sim["demand_coverage_pct"] == 70.18
    assert sim["annual_overflow_l"] == 13622
    # ML estimates are present and in a sane range (exact values depend on
    # the scikit-learn version, so do not pin them).
    ml = data["ml_estimates"]
    assert 40000 < ml["annual_harvest_l"] < 100000
    assert 1000 < ml["tank_l"] < 12000
    assert data["warnings"] == []


def test_api_rejects_missing_and_invalid_fields(client):
    response = client.post("/api/predict", json={"roof_area": "big"})
    assert response.status_code == 400
    errors = response.get_json()["errors"]
    assert "roof_area" in errors
    assert "occupants" in errors
    assert "roof_material" in errors
    assert "soil_class" in errors


def test_api_rejects_bad_pin_and_fractional_occupants(client):
    payload = dict(COIMBATORE, pin_code="123", occupants=2.5)
    response = client.post("/api/predict", json=payload)
    assert response.status_code == 400
    errors = response.get_json()["errors"]
    assert "pin_code" in errors
    assert "occupants" in errors


def test_api_warns_but_succeeds_outside_training_range(client):
    payload = dict(COIMBATORE, roof_area=500, annual_rainfall=2000)
    response = client.post("/api/predict", json=payload)
    assert response.status_code == 200
    warnings = response.get_json()["warnings"]
    assert any("Roof area" in w for w in warnings)
    assert any("Annual rainfall" in w for w in warnings)
