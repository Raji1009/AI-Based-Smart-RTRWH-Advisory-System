/**
 * validation.js — check the JSON the React form sends to POST /api/predict.
 *
 * Two different ideas live here:
 *  1. ERRORS  -> the input is impossible/missing, so we reply HTTP 400 with a
 *     helpful message per field (the React form shows them under each input).
 *  2. WARNINGS (in simulator.js) -> the input is possible but outside the
 *     range the ML model was trained on, so we still answer, with a caution.
 */
import { RUNOFF_COEFFICIENTS, SOIL_CLASSES } from "./simulator.js";

// field -> { label, min, max, integer }  (same bounds as the Flask version)
const NUMERIC_FIELDS = {
  roof_area: { label: "Roof area (m²)", min: 0.0001, max: 10000, integer: false },
  occupants: { label: "Occupants", min: 1, max: 100, integer: true },
  garden_area: { label: "Garden area (m²)", min: 0, max: 10000, integer: false },
  annual_rainfall: { label: "Annual rainfall (mm/year)", min: 0, max: 20000, integer: false },
  gw_depth: { label: "Groundwater depth (m)", min: 0, max: 500, integer: false },
  ground_slope: { label: "Ground slope (%)", min: 0, max: 100, integer: false },
};

/**
 * Validate the request body. Returns { values, errors } where `values` holds
 * clean numbers/strings ready for the simulator, and `errors` maps a field
 * name to a human-readable message. If errors is empty, the input is good.
 */
export function validatePayload(data) {
  const values = {};
  const errors = {};

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { values: {}, errors: { body: "Request body must be a JSON object." } };
  }

  // PIN code is optional. For now it is only a label — live PIN lookup and
  // live IMD/CGWB/SoilGrids data are not integrated yet.
  const pin = data.pin_code;
  if (pin === undefined || pin === null || (typeof pin === "string" && pin.trim() === "")) {
    values.pin_code = null;
  } else if (typeof pin === "string" && /^\d{6}$/.test(pin.trim())) {
    values.pin_code = pin.trim();
  } else {
    errors.pin_code = "PIN code must be exactly 6 digits, or left blank.";
  }

  for (const [field, rule] of Object.entries(NUMERIC_FIELDS)) {
    const raw = data[field];
    if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")) {
      errors[field] = `${rule.label} is required.`;
      continue;
    }
    const number = Number(raw);
    if (!Number.isFinite(number)) {
      errors[field] = `${rule.label} must be a number.`;
      continue;
    }
    if (rule.integer && !Number.isInteger(number)) {
      errors[field] = `${rule.label} must be a whole number.`;
      continue;
    }
    if (number < rule.min || number > rule.max) {
      errors[field] = `${rule.label} must be between ${rule.min} and ${rule.max}.`;
      continue;
    }
    values[field] = number;
  }

  if (Object.hasOwn(RUNOFF_COEFFICIENTS, data.roof_material)) {
    values.roof_material = data.roof_material;
  } else {
    errors.roof_material =
      `Roof material must be one of: ${Object.keys(RUNOFF_COEFFICIENTS).join(", ")}.`;
  }

  if (SOIL_CLASSES.includes(data.soil_class)) {
    values.soil_class = data.soil_class;
  } else {
    errors.soil_class = `Soil class must be one of: ${SOIL_CLASSES.join(", ")}.`;
  }

  return { values, errors };
}
