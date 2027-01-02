/**
 * Unit tests for the simulator — run with `npm test` from the project root.
 * These numbers come from the research pipeline/paper, so if a test fails,
 * the JavaScript port no longer matches the original model.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { simulate } from "../src/simulator.js";

// The paper's hypothetical Coimbatore-like example house.
const COIMBATORE = {
  roof_area: 120,
  roof_material: "RCC",
  occupants: 4,
  garden_area: 30,
  annual_rainfall: 700,
  soil_class: "Loam",
  gw_depth: 4.5,
  ground_slope: 2,
};

test("Coimbatore case matches the paper exactly", () => {
  const r = simulate(COIMBATORE);
  assert.equal(r.annual_harvest_l, 68952);
  assert.equal(r.annual_demand_l, 78840);
  assert.equal(r.recommended_tank_l, 5500);
  assert.equal(r.annual_supply_l, 55330);
  assert.equal(r.demand_coverage_pct, 70.18);
  assert.equal(r.annual_overflow_l, 13622);
  assert.equal(r.monthly.length, 12);
});

test("TC-SIM-04: big roof + small demand needs only a 3,000 L tank", () => {
  // 200 m² Metal roof, 1,200 mm rain, 2 occupants, 10 m² garden.
  // Most harvested water overflows, so a huge tank is NOT needed.
  const r = simulate({
    roof_area: 200,
    roof_material: "Metal",
    occupants: 2,
    garden_area: 10,
    annual_rainfall: 1200,
    soil_class: "Loam",
    gw_depth: 4.5,
    ground_slope: 2,
  });
  assert.equal(r.recommended_tank_l, 3000);
  assert.equal(r.annual_harvest_l, 211680);
  assert.equal(r.annual_demand_l, 37230);
});

test("recharge pit passes for the Coimbatore case", () => {
  const r = simulate(COIMBATORE);
  assert.equal(r.recharge_pit.recommended, true);
  assert.ok(r.recharge_pit.checks.every((c) => c.passed));
});

test("recharge pit fails on Clay soil, shallow groundwater and steep slope", () => {
  const clay = simulate({ ...COIMBATORE, soil_class: "Clay" });
  assert.equal(clay.recharge_pit.recommended, false);
  assert.equal(clay.recharge_pit.checks[0].passed, false);

  const shallow = simulate({ ...COIMBATORE, gw_depth: 2 });
  assert.equal(shallow.recharge_pit.recommended, false);
  assert.equal(shallow.recharge_pit.checks[1].passed, false);

  const steep = simulate({ ...COIMBATORE, ground_slope: 6 });
  assert.equal(steep.recharge_pit.recommended, false);
  assert.equal(steep.recharge_pit.checks[2].passed, false);
});
