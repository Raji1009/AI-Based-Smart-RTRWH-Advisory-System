-- schema.sql — MySQL tables for accounts, sessions and saved calculations.
--
-- You normally do NOT need to run this by hand: the server runs the same
-- CREATE TABLE IF NOT EXISTS statements automatically when it connects
-- (see server/src/db.js), including adding calculations.user_id to a
-- database created before login existed. This file is here so you can
-- read the schema, run it yourself in MySQL Workbench / the mysql CLI,
-- and learn from it.
--
-- Design ideas:
--   * users.password_hash holds a scrypt hash, NEVER the plain password.
--   * sessions.token_hash holds SHA-256 of the cookie token, never the
--     token itself. Deleting a session row logs that browser out.
--   * calculations.user_id says whose history a row belongs to. Rows saved
--     before login existed have user_id = NULL and belong to nobody.
--   * Important calculation fields get real columns (queryable with
--     WHERE / ORDER BY / AVG), and the full inputs / simulator / ML objects
--     are also stored as JSON columns so the app can rebuild the result.

CREATE TABLE IF NOT EXISTS users (
  id            BIGINT       NOT NULL AUTO_INCREMENT,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL,  -- stored trimmed + lowercase
  password_hash VARCHAR(255) NOT NULL,  -- "scrypt$<salt>$<hash>"
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sessions (
  id         BIGINT    NOT NULL AUTO_INCREMENT,
  user_id    BIGINT    NOT NULL,
  token_hash CHAR(64)  NOT NULL,  -- SHA-256 hex of the cookie token
  expires_at TIMESTAMP NOT NULL,  -- 7 days after login
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sessions_token_hash (token_hash),
  KEY idx_sessions_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS calculations (
  id                        BIGINT       NOT NULL AUTO_INCREMENT,
  user_id                   BIGINT       NULL,  -- owner; NULL = pre-login row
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
  KEY idx_calculations_user_id (user_id),
  KEY idx_calculations_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- If your calculations table was created before login existed, the server
-- runs this migration automatically on connect (safe to run by hand too;
-- "duplicate column" just means it was already done):
--   ALTER TABLE calculations ADD COLUMN user_id BIGINT NULL AFTER id;
--   ALTER TABLE calculations ADD KEY idx_calculations_user_id (user_id);
