/**
 * simulator.js — the "physics" heart of the project.
 *
 * This is a JavaScript port of the exact monthly water-balance logic from the
 * research pipeline (rtrwh_pipeline.py) that generated the synthetic dataset.
 * It has NO web, database or ML code in it, so it can be unit-tested alone
 * (see server/tests/simulator.test.js).
 *
 * Idea in one line: rain falls on the roof -> some is harvested into a tank ->
 * the house uses water from the tank every month -> whatever does not fit in
 * the tank overflows. We try every tank size from 500 L to 20,000 L and pick
 * the smallest one that still supplies at least 90% of what the biggest
 * (20,000 L) tank would supply.
 */

// Fixed illustrative seasonal profile (Jan..Dec). The shares are normalised
// (divided by their total, 1.00) before use, exactly like the Python code.
const RAW_MONTHLY_SHARES = [0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.09, 0.10, 0.16, 0.15, 0.08];
const SHARES_TOTAL = RAW_MONTHLY_SHARES.reduce((sum, s) => sum + s, 0);
export const MONTHLY_SHARES = RAW_MONTHLY_SHARES.map((s) => s / SHARES_TOTAL);

export const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// Runoff coefficient = fraction of rain on the roof that actually reaches the
// tank (the rest splashes off, evaporates, or is lost in gutters/filters).
export const RUNOFF_COEFFICIENTS = { RCC: 0.85, Tile: 0.75, Metal: 0.90 };
export const SOIL_CLASSES = ["Sandy", "Loam", "Red Loam", "Gravel", "Clay"];

const MONTHLY_LOSS_MM = 2;               // assumed monthly loss allowance (first-flush etc.)
const DEMAND_PER_PERSON_L_PER_DAY = 45;  // non-potable use: flushing, washing, cleaning
const DEMAND_PER_GARDEN_M2_L_PER_DAY = 1.2;

const CANDIDATE_TANKS_L = [];
for (let size = 500; size <= 20000; size += 500) CANDIDATE_TANKS_L.push(size);
const REFERENCE_TANK_L = 20000;
const TANK_TARGET_FRACTION = 0.90; // smallest tank giving >= 90% of reference supply

// Ranges used to generate the synthetic training data. Inputs outside these
// ranges still simulate fine, but the ML estimate becomes an extrapolation,
// so the API returns a warning (not an error) for them.
export const TRAINING_RANGES = {
  roof_area: { low: 40, high: 250, unit: "m²", label: "Roof area" },
  occupants: { low: 1, high: 8, unit: "people", label: "Occupants" },
  garden_area: { low: 0, high: 100, unit: "m²", label: "Garden area" },
  annual_rainfall: { low: 450, high: 1200, unit: "mm/year", label: "Annual rainfall" },
  gw_depth: { low: 1.5, high: 25, unit: "m", label: "Groundwater depth" },
  ground_slope: { low: 0.5, high: 8, unit: "%", label: "Ground slope" },
};

const round2 = (n) => Math.round(n * 100) / 100;

/** Split annual rainfall (mm) into 12 months using the seasonal profile. */
export function monthlyRainfall(annualRainfallMm) {
  return MONTHLY_SHARES.map((share) => annualRainfallMm * share);
}

/**
 * Coefficient of variation of monthly rainfall (population std / mean).
 * The ML model uses this as a feature, so it must match the dataset column
 * `rainfall_cv` exactly (NumPy population standard deviation in Python).
 */
export function rainfallCv(annualRainfallMm) {
  const months = monthlyRainfall(annualRainfallMm);
  const mean = months.reduce((a, b) => a + b, 0) / months.length;
  if (mean === 0) return 0;
  const variance = months.reduce((sum, m) => sum + (m - mean) ** 2, 0) / months.length;
  return Math.sqrt(variance) / mean;
}

/**
 * Harvest per month in litres.
 * harvest = max(rain_mm - 2 mm loss, 0) * roof_area_m2 * runoff_coeff
 * (1 mm of rain over 1 m² equals 1 litre, so the units work out.)
 */
export function monthlyHarvestLitres(rainMm, roofAreaM2, runoffCoeff) {
  return rainMm.map((r) => Math.max(r - MONTHLY_LOSS_MM, 0) * roofAreaM2 * runoffCoeff);
}

/** Non-potable demand per month: (45 L/person/day + 1.2 L/m² garden/day) * days. */
export function monthlyDemandLitres(occupants, gardenAreaM2) {
  const daily = DEMAND_PER_PERSON_L_PER_DAY * occupants
    + DEMAND_PER_GARDEN_M2_L_PER_DAY * gardenAreaM2;
  return DAYS_IN_MONTH.map((days) => daily * days);
}

/**
 * The 12-month "bucket model" for one tank size.
 * Each month: add harvest to storage, overflow whatever exceeds capacity,
 * then use up to the month's demand from what is stored.
 * Returns { supply, overflow } for the whole year.
 */
export function waterBalance(harvest, demand, capacityL) {
  let storage = 0;
  let supplied = 0;
  let overflow = 0;
  for (let i = 0; i < 12; i++) {
    const available = storage + harvest[i];
    const stored = Math.min(available, capacityL);
    overflow += Math.max(available - capacityL, 0);
    const used = Math.min(stored, demand[i]);
    storage = stored - used;
    supplied += used;
  }
  return { supply: supplied, overflow };
}

/** Month-by-month rows for the chosen tank size (for the table in the UI). */
export function monthlyDetail(rainMm, harvest, demand, capacityL) {
  const rows = [];
  let storage = 0;
  for (let i = 0; i < 12; i++) {
    const available = storage + harvest[i];
    const stored = Math.min(available, capacityL);
    const overflow = Math.max(available - capacityL, 0);
    const used = Math.min(stored, demand[i]);
    storage = stored - used;
    rows.push({
      month: MONTH_NAMES[i],
      days: DAYS_IN_MONTH[i],
      rain_mm: round2(rainMm[i]),
      harvest_l: round2(harvest[i]),
      demand_l: round2(demand[i]),
      supplied_l: round2(used),
      overflow_l: round2(overflow),
      end_storage_l: round2(storage),
    });
  }
  return rows;
}

/**
 * Choose the recommended tank: the smallest candidate (500..20,000 L in
 * 500 L steps) whose annual supply is at least 90% of the supply from the
 * 20,000 L reference tank. Bigger tanks cost more but add little supply
 * beyond this point — that trade-off is the whole point of the 90% rule.
 */
export function chooseTank(harvest, demand) {
  const reference = waterBalance(harvest, demand, REFERENCE_TANK_L);
  for (const capacity of CANDIDATE_TANKS_L) {
    const { supply, overflow } = waterBalance(harvest, demand, capacity);
    if (supply >= TANK_TARGET_FRACTION * reference.supply) {
      return { tankL: capacity, supplyL: supply, overflowL: overflow };
    }
  }
  // Unreachable: the 20,000 L candidate always meets its own 90% target.
  return { tankL: REFERENCE_TANK_L, supplyL: reference.supply, overflowL: reference.overflow };
}

/**
 * Preliminary groundwater recharge-pit screening (a simple rule, NOT a
 * geotechnical design). Passes only when ALL of these hold:
 * soil is not Clay, groundwater depth >= 3 m, slope <= 5%, overflow > 0.
 * Each rule is returned with a readable reason so the UI can explain itself.
 */
export function rechargePitAssessment(soilClass, gwDepthM, groundSlopePct, annualOverflowL) {
  const checks = [
    {
      rule: "Soil is not Clay (clay drains too slowly)",
      passed: soilClass !== "Clay",
      detail: `Soil class is ${soilClass}.`,
    },
    {
      rule: "Groundwater depth is at least 3 m",
      passed: gwDepthM >= 3,
      detail: `Groundwater depth is ${gwDepthM} m.`,
    },
    {
      rule: "Ground slope is at most 5%",
      passed: groundSlopePct <= 5,
      detail: `Ground slope is ${groundSlopePct}%.`,
    },
    {
      rule: "There is overflow water available to recharge",
      passed: annualOverflowL > 0,
      detail: `Annual overflow is ${Math.round(annualOverflowL).toLocaleString("en-IN")} L.`,
    },
  ];
  const recommended = checks.every((c) => c.passed);
  return {
    recommended,
    summary: recommended
      ? "Passes the preliminary recharge-pit screening."
      : "Does not pass the preliminary recharge-pit screening.",
    checks,
  };
}

/** Run the full advisory simulation for one household. */
export function simulate({ roof_area, roof_material, occupants, garden_area, annual_rainfall, soil_class, gw_depth, ground_slope }) {
  const runoffCoeff = RUNOFF_COEFFICIENTS[roof_material];
  const rain = monthlyRainfall(annual_rainfall);
  const harvest = monthlyHarvestLitres(rain, roof_area, runoffCoeff);
  const demand = monthlyDemandLitres(occupants, garden_area);

  const { tankL, supplyL, overflowL } = chooseTank(harvest, demand);
  const annualHarvest = harvest.reduce((a, b) => a + b, 0);
  const annualDemand = demand.reduce((a, b) => a + b, 0);
  const coveragePct = annualDemand ? (100 * supplyL) / annualDemand : 0;

  return {
    runoff_coeff: runoffCoeff,
    annual_harvest_l: round2(annualHarvest),
    annual_demand_l: round2(annualDemand),
    recommended_tank_l: tankL,
    annual_supply_l: round2(supplyL),
    annual_overflow_l: round2(overflowL),
    demand_coverage_pct: round2(coveragePct),
    monthly: monthlyDetail(rain, harvest, demand, tankL),
    recharge_pit: rechargePitAssessment(soil_class, gw_depth, ground_slope, overflowL),
  };
}

/** Warn (do not fail) when an input is outside the synthetic training range. */
export function trainingRangeWarnings(values) {
  const warnings = [];
  for (const [field, range] of Object.entries(TRAINING_RANGES)) {
    const value = values[field];
    if (value === undefined || value === null) continue;
    if (value < range.low || value > range.high) {
      warnings.push(
        `${range.label} (${value} ${range.unit}) is outside the range used to ` +
        `generate the synthetic training data (${range.low}–${range.high} ${range.unit}). ` +
        "The simulator result still applies, but the ML estimate is an " +
        "extrapolation and should be treated with extra caution."
      );
    }
  }
  return warnings;
}
