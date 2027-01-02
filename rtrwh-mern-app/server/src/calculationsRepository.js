/**
 * calculationsRepository.js — saving/reading calculations in MySQL.
 *
 * This replaces the old Mongoose model. Two rules to learn from here:
 *   1. Always use ? placeholders with a params array (parameterized
 *      queries). Never build SQL by string interpolation — that is how SQL
 *      injection happens.
 *   2. Important fields go into real columns (queryable with WHERE/ORDER
 *      BY), and the full objects also go into JSON columns so the React
 *      history list can show exactly what was calculated.
 *
 * Table definition: server/sql/schema.sql (created automatically on connect).
 */
import { query } from "./db.js";

const INSERT_SQL = `
INSERT INTO calculations (
  user_id,
  pin_code, roof_area, roof_material, occupants, garden_area,
  annual_rainfall, soil_class, gw_depth, ground_slope,
  annual_harvest_l, recommended_tank_l, demand_coverage_pct,
  annual_overflow_l, recharge_pit_recommended,
  inputs, simulator, ml_estimates
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

// LIMIT is built from a clamped integer below (never raw user text), because
// some MySQL versions reject a ? placeholder in LIMIT with prepared queries.
// WHERE user_id = ? is what makes history private: each user only ever sees
// their own rows (old pre-login rows have user_id NULL and match nobody).
const listSql = (limit) => `
SELECT id, inputs, simulator, ml_estimates, created_at
FROM calculations
WHERE user_id = ?
ORDER BY created_at DESC, id DESC
LIMIT ${limit}`;

/** Save one calculation for a user. Returns the new row id. Throws on DB
 *  errors — the caller (app.js) catches so a save failure never fails a
 *  prediction. */
export async function saveCalculation({ userId, inputs, simulator, ml_estimates }) {
  const result = await query(INSERT_SQL, [
    userId,
    inputs.pin_code ?? null,
    inputs.roof_area,
    inputs.roof_material,
    inputs.occupants,
    inputs.garden_area,
    inputs.annual_rainfall,
    inputs.soil_class,
    inputs.gw_depth,
    inputs.ground_slope,
    simulator.annual_harvest_l,
    simulator.recommended_tank_l,
    simulator.demand_coverage_pct,
    simulator.annual_overflow_l,
    simulator.recharge_pit?.recommended ? 1 : 0,
    JSON.stringify(inputs),
    JSON.stringify(simulator),
    JSON.stringify(ml_estimates),
  ]);
  return result.insertId;
}

// mysql2 returns JSON columns already parsed into objects; be defensive in
// case a driver/config returns them as strings.
const asObject = (v) => (typeof v === "string" ? JSON.parse(v) : v);

/** One user's most recent calculations first, shaped for the React
 *  HistoryList: { id, inputs, simulator, ml_estimates, createdAt } */
export async function listCalculations(userId, limit = 20) {
  const safeLimit = Math.min(100, Math.max(1, Math.trunc(limit) || 20));
  const rows = await query(listSql(safeLimit), [userId]);
  return rows.map((row) => ({
    id: Number(row.id),
    inputs: asObject(row.inputs),
    simulator: asObject(row.simulator),
    ml_estimates: asObject(row.ml_estimates),
    createdAt: new Date(row.created_at).toISOString(),
  }));
}
