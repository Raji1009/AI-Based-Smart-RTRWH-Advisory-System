-- schema.sql — MySQL table for saved rainwater calculations.
--
-- You normally do NOT need to run this by hand: the server runs the same
-- CREATE TABLE IF NOT EXISTS automatically when it connects (see
-- server/src/db.js). This file is here so you can read the schema, run it
-- yourself in MySQL Workbench / the mysql CLI, and learn from it.
--
-- Design idea: the important fields get real columns (so you can query them
-- with WHERE / ORDER BY / AVG), and the full inputs / simulator / ML objects
-- are also stored as JSON columns so the app can rebuild the exact result.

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
