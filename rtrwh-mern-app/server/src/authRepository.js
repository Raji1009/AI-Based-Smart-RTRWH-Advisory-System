/**
 * authRepository.js — users + sessions tables in MySQL.
 *
 * Same rule as calculationsRepository.js: always ? placeholders, never
 * string-interpolate values into SQL.
 *
 * Tables (see server/sql/schema.sql):
 *   users    — one row per registered user, password stored ONLY as a
 *              scrypt hash (see auth.js).
 *   sessions — one row per login. Stores the SHA-256 hash of the cookie
 *              token, never the token itself, plus an expiry time.
 */
import { query } from "./db.js";
import { hashSessionToken, sessionExpiryDate } from "./auth.js";

// Shape returned to the client. Never include password_hash here!
const publicUser = (row) => ({
  id: Number(row.id),
  name: row.name,
  email: row.email,
});

/** Create a user. Throws with code ER_DUP_ENTRY if the email exists. */
export async function createUser({ name, email, passwordHash }) {
  const result = await query(
    "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
    [name, email, passwordHash],
  );
  return { id: Number(result.insertId), name, email };
}

/** Find a user by (already normalized) email, including the password hash
 *  for login verification. Returns null when there is no such user. */
export async function findUserByEmail(email) {
  const rows = await query(
    "SELECT id, name, email, password_hash FROM users WHERE email = ? LIMIT 1",
    [email],
  );
  return rows[0] ?? null;
}

/** Start a session for a user; returns nothing (caller sets the cookie). */
export async function createSession(userId, token) {
  // Tidy up: drop this user's expired sessions while we are here.
  await query("DELETE FROM sessions WHERE user_id = ? AND expires_at <= NOW()", [userId]);
  await query(
    "INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)",
    [userId, hashSessionToken(token), sessionExpiryDate()],
  );
}

/** The logged-in user for a cookie token, or null if the session is
 *  unknown or expired. */
export async function findUserBySessionToken(token) {
  if (!token) return null;
  const rows = await query(
    `SELECT u.id, u.name, u.email
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > NOW()
     LIMIT 1`,
    [hashSessionToken(token)],
  );
  return rows[0] ? publicUser(rows[0]) : null;
}

/** End a session (logout). Safe to call with an unknown token. */
export async function deleteSession(token) {
  if (!token) return;
  await query("DELETE FROM sessions WHERE token_hash = ?", [hashSessionToken(token)]);
}
