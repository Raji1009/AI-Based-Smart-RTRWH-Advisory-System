/**
 * db.js — optional MySQL connection (mysql2, promise API).
 *
 * The app must work with NO database (for example while learning locally, or
 * before you create a free cloud MySQL account), so we only connect when the
 * MYSQL_URL environment variable is set (DATABASE_URL is accepted as a
 * fallback). MYSQL_URL looks like:
 *
 *   mysql://username:password@host:3306/database_name
 *
 * Cloud MySQL providers (TiDB Cloud, Aiven, ...) usually require SSL/TLS.
 * Set MYSQL_SSL=true in that case (or include an ssl parameter in the URL,
 * e.g. ?ssl-mode=REQUIRED) and we enable TLS. Never commit the real URL —
 * it contains your database password; keep it in .env / Vercel settings.
 *
 * If connecting fails we log it and keep running — predictions never depend
 * on the database.
 */
import mysql from "mysql2/promise";

// The same DDL lives in server/sql/schema.sql for reading/learning. Running
// CREATE TABLE IF NOT EXISTS at connect time means a fresh empty database
// just works — no manual setup step.
export const CREATE_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS calculations (
  id                        BIGINT       NOT NULL AUTO_INCREMENT,
  pin_code                  VARCHAR(6)   NULL,
  roof_area                 DECIMAL(10,2) NOT NULL,
  roof_material             VARCHAR(20)  NOT NULL,
  occupants                 INT          NOT NULL,
  garden_area               DECIMAL(10,2) NOT NULL,
  annual_rainfall           DECIMAL(10,2) NOT NULL,
  soil_class                VARCHAR(30)  NOT NULL,
  gw_depth                  DECIMAL(10,2) NOT NULL,
  ground_slope              DECIMAL(10,2) NOT NULL,
  annual_harvest_l          DECIMAL(14,2) NOT NULL,
  recommended_tank_l        INT          NOT NULL,
  demand_coverage_pct       DECIMAL(6,2) NOT NULL,
  annual_overflow_l         DECIMAL(14,2) NOT NULL,
  recharge_pit_recommended  BOOLEAN      NOT NULL DEFAULT FALSE,
  inputs                    JSON         NOT NULL,
  simulator                 JSON         NOT NULL,
  ml_estimates              JSON         NOT NULL,
  created_at                TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_calculations_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

let pool = null;
let connected = false;

function sslEnabled(url) {
  if (/^(1|true|yes)$/i.test(process.env.MYSQL_SSL || "")) return true;
  // e.g. ?ssl=true, ?ssl-mode=REQUIRED, ?sslmode=require in the URL itself.
  return /[?&]ssl(-mode|mode)?=(true|required?|verify)/i.test(url);
}

/**
 * Connect (once) and make sure the calculations table exists.
 * Returns true when MySQL is ready, false when no URL is set or the
 * connection failed. Never throws.
 */
export async function connectDb() {
  if (connected && pool) return true;
  const url = process.env.MYSQL_URL || process.env.DATABASE_URL;
  if (!url) {
    console.log("MYSQL_URL not set — running without a database (history saving disabled).");
    return false;
  }
  try {
    pool = mysql.createPool({
      uri: url,
      // Small pool: fine locally, and friendly to serverless (Vercel) where
      // many short-lived instances may each open their own pool.
      connectionLimit: 5,
      waitForConnections: true,
      connectTimeout: 5000,
      ...(sslEnabled(url) ? { ssl: { rejectUnauthorized: false } } : {}),
    });
    await pool.query(CREATE_TABLE_SQL);
    connected = true;
    console.log("Connected to MySQL.");
  } catch (err) {
    connected = false;
    console.error("MySQL connection failed (app continues without history):", err.message);
    if (pool) { try { await pool.end(); } catch { /* ignore */ } pool = null; }
  }
  return connected;
}

export function isDbConnected() {
  return connected && pool !== null;
}

/** The mysql2 promise pool, or null when no database is connected. */
export function getPool() {
  return isDbConnected() ? pool : null;
}

/** Run a parameterized query: query("SELECT ... WHERE id = ?", [id]). */
export async function query(sql, params = []) {
  const p = getPool();
  if (!p) throw new Error("MySQL is not connected");
  const [rows] = await p.execute(sql, params);
  return rows;
}
