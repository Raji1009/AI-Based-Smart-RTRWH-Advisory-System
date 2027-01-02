/**
 * auth.js — password hashing, session tokens and cookies.
 *
 * Security ideas to learn from this file:
 *   1. NEVER store a plain-text password. We store a one-way scrypt hash
 *      with a random salt per user, like:  scrypt$<salt>$<hash>
 *      Even if someone reads the users table, they cannot see passwords.
 *   2. The browser cookie holds a random session token. The database only
 *      stores the SHA-256 hash of that token (sessions.token_hash), so a
 *      leaked database cannot be used to impersonate a logged-in user.
 *   3. Password comparison uses crypto.timingSafeEqual so the comparison
 *      time does not leak how many characters matched.
 *
 * Everything here uses Node's built-in `crypto` module — no extra packages
 * and no JWT secret environment variable to manage.
 */
import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);

// scrypt work factors. N=16384, r=8, p=1 is the classic interactive-login
// setting: hashing takes roughly 50-100 ms, which is fine for a login but
// makes brute-force guessing expensive for an attacker.
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 };
const KEY_LENGTH = 64; // bytes of derived key
const SALT_LENGTH = 16; // bytes of random salt per password

export const SESSION_COOKIE = "rtrwh_session";
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 days

/** Hash a password for storage: "scrypt$<salt>$<hash>" (base64url parts). */
export async function hashPassword(password) {
  const salt = randomBytes(SALT_LENGTH);
  const derived = await scrypt(password, salt, KEY_LENGTH, SCRYPT_OPTIONS);
  return `scrypt$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

/** Check a login attempt against a stored "scrypt$salt$hash" string. */
export async function verifyPassword(password, storedHash) {
  try {
    const [scheme, saltPart, hashPart] = String(storedHash).split("$");
    if (scheme !== "scrypt" || !saltPart || !hashPart) return false;
    const salt = Buffer.from(saltPart, "base64url");
    const expected = Buffer.from(hashPart, "base64url");
    if (salt.length === 0 || expected.length === 0) return false;
    const derived = await scrypt(password, salt, expected.length, SCRYPT_OPTIONS);
    // timingSafeEqual throws on different lengths, so check first.
    return derived.length === expected.length && timingSafeEqual(derived, expected);
  } catch {
    return false; // malformed stored hash -> simply "does not match"
  }
}

// A valid-looking hash that matches no password. Login verifies against this
// when the email does not exist, so response timing does not reveal whether
// an email is registered.
export const DUMMY_PASSWORD_HASH =
  `scrypt$${Buffer.alloc(SALT_LENGTH).toString("base64url")}` +
  `$${Buffer.alloc(KEY_LENGTH).toString("base64url")}`;

/** A new random session token (this exact value goes in the cookie). */
export function generateSessionToken() {
  return randomBytes(32).toString("base64url");
}

/** SHA-256 hex of a session token — this is what the database stores. */
export function hashSessionToken(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}

/** When a session created now should expire. */
export function sessionExpiryDate(from = new Date()) {
  return new Date(from.getTime() + SESSION_MAX_AGE_SECONDS * 1000);
}

/** Parse the Cookie request header into a plain { name: value } object. */
export function parseCookies(req) {
  const header = req.headers?.cookie || "";
  const cookies = {};
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const name = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (name) {
      try {
        cookies[name] = decodeURIComponent(value);
      } catch {
        cookies[name] = value;
      }
    }
  }
  return cookies;
}

// Secure cookies only travel over HTTPS. Locally (http://localhost) that
// would break login, so only set Secure in production / behind HTTPS proxy
// (Vercel sets x-forwarded-proto: https).
function isSecureRequest(req) {
  if (process.env.NODE_ENV === "production") return true;
  const proto = String(req.headers?.["x-forwarded-proto"] || "").split(",")[0].trim();
  return proto === "https";
}

function cookieAttributes(req, maxAgeSeconds) {
  const parts = [
    "HttpOnly", // JavaScript in the page cannot read the token (XSS safety)
    "SameSite=Lax", // not sent on cross-site POSTs (CSRF safety)
    "Path=/",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isSecureRequest(req)) parts.push("Secure");
  return parts.join("; ");
}

/** Set-Cookie header value that logs the browser in. */
export function buildSessionCookie(req, token) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; ` +
    cookieAttributes(req, SESSION_MAX_AGE_SECONDS);
}

/** Set-Cookie header value that immediately expires the cookie (logout). */
export function buildClearSessionCookie(req) {
  return `${SESSION_COOKIE}=; ${cookieAttributes(req, 0)}`;
}

/** The session token from the request cookie, or null. */
export function sessionTokenFromRequest(req) {
  return parseCookies(req)[SESSION_COOKIE] || null;
}

// ---------------------------------------------------------------------------
// Input validation for register/login (kept here so app.js stays readable).
// Each returns { values, errors } like validation.js does for predictions.
// ---------------------------------------------------------------------------

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email) {
  return String(email ?? "").trim().toLowerCase();
}

export function validateRegisterPayload(body) {
  const errors = {};
  const name = String(body?.name ?? "").trim();
  const email = normalizeEmail(body?.email);
  const password = String(body?.password ?? "");

  if (name.length < 2 || name.length > 100) {
    errors.name = "Name must be between 2 and 100 characters.";
  }
  if (!EMAIL_PATTERN.test(email) || email.length > 255) {
    errors.email = "Enter a valid email address.";
  }
  if (password.length < 8) {
    errors.password = "Password must be at least 8 characters.";
  }
  return { values: { name, email, password }, errors };
}

export function validateLoginPayload(body) {
  const errors = {};
  const email = normalizeEmail(body?.email);
  const password = String(body?.password ?? "");

  if (!EMAIL_PATTERN.test(email)) errors.email = "Enter a valid email address.";
  if (!password) errors.password = "Enter your password.";
  return { values: { email, password }, errors };
}
