/**
 * Unit tests for auth helpers — run with `npm test` from the project root.
 * These cover the pure functions in auth.js (hashing, tokens, cookies,
 * validation). The full register/login round-trip needs a real MySQL
 * database, so it is verified against the live deployment instead.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildClearSessionCookie,
  buildSessionCookie,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  parseCookies,
  SESSION_COOKIE,
  validateLoginPayload,
  validateRegisterPayload,
  verifyPassword,
} from "../src/auth.js";

test("password hash has scrypt$salt$hash format and verifies", async () => {
  const stored = await hashPassword("correct horse battery");
  const parts = stored.split("$");
  assert.equal(parts.length, 3);
  assert.equal(parts[0], "scrypt");
  assert.ok(parts[1].length > 0 && parts[2].length > 0);
  assert.ok(!stored.includes("correct horse")); // never plain text
  assert.equal(await verifyPassword("correct horse battery", stored), true);
});

test("wrong password does not verify", async () => {
  const stored = await hashPassword("correct horse battery");
  assert.equal(await verifyPassword("wrong password", stored), false);
  assert.equal(await verifyPassword("", stored), false);
});

test("same password hashes differently each time (random salt)", async () => {
  const a = await hashPassword("same-password-123");
  const b = await hashPassword("same-password-123");
  assert.notEqual(a, b);
  assert.equal(await verifyPassword("same-password-123", a), true);
  assert.equal(await verifyPassword("same-password-123", b), true);
});

test("malformed stored hash never verifies", async () => {
  assert.equal(await verifyPassword("anything", "not-a-hash"), false);
  assert.equal(await verifyPassword("anything", ""), false);
  assert.equal(await verifyPassword("anything", "scrypt$$"), false);
});

test("session token hash is stable SHA-256 hex, token itself is random", () => {
  const token = generateSessionToken();
  assert.ok(token.length >= 40);
  assert.notEqual(generateSessionToken(), token);
  const hash = hashSessionToken(token);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(hashSessionToken(token), hash); // deterministic lookup key
  assert.notEqual(hash, token); // database never stores the real token
});

test("session cookie is httpOnly, SameSite=Lax, 7 days; Secure only on https", () => {
  const local = buildSessionCookie({ headers: {} }, "tok123");
  assert.ok(local.startsWith(`${SESSION_COOKIE}=tok123;`));
  assert.ok(local.includes("HttpOnly"));
  assert.ok(local.includes("SameSite=Lax"));
  assert.ok(local.includes("Path=/"));
  assert.ok(local.includes(`Max-Age=${7 * 24 * 60 * 60}`));
  assert.ok(!local.includes("Secure")); // plain http://localhost still works

  const deployed = buildSessionCookie(
    { headers: { "x-forwarded-proto": "https" } },
    "tok123",
  );
  assert.ok(deployed.includes("Secure"));

  const cleared = buildClearSessionCookie({ headers: {} });
  assert.ok(cleared.startsWith(`${SESSION_COOKIE}=;`));
  assert.ok(cleared.includes("Max-Age=0"));
});

test("parseCookies reads the session cookie among others", () => {
  const req = { headers: { cookie: `theme=dark; ${SESSION_COOKIE}=abc%20def; x=1` } };
  const cookies = parseCookies(req);
  assert.equal(cookies[SESSION_COOKIE], "abc def");
  assert.equal(cookies.theme, "dark");
  assert.deepEqual(parseCookies({ headers: {} }), {});
});

test("register validation: name, email format, password length, normalization", () => {
  const ok = validateRegisterPayload({
    name: "  Pari  ",
    email: "  Pari@Example.COM ",
    password: "long-enough",
  });
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.values.name, "Pari");
  assert.equal(ok.values.email, "pari@example.com"); // trimmed + lowercase

  const bad = validateRegisterPayload({ name: "P", email: "not-an-email", password: "short" });
  assert.ok(bad.errors.name);
  assert.ok(bad.errors.email);
  assert.ok(bad.errors.password);
});

test("login validation: email format and password present", () => {
  const ok = validateLoginPayload({ email: "Pari@Example.com", password: "x" });
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.values.email, "pari@example.com");

  const bad = validateLoginPayload({ email: "nope", password: "" });
  assert.ok(bad.errors.email);
  assert.ok(bad.errors.password);
});
