/**
 * api.js — all communication between React (frontend) and Express (backend)
 * lives in this one small file, so the components stay clean.
 *
 * In development Vite proxies /api to http://localhost:5000.
 * In production Express serves this built client, so /api is same-origin.
 *
 * credentials: "include" makes the browser send/receive the httpOnly
 * session cookie that login sets — without it, the server would not know
 * who is logged in.
 */

async function request(path, options = {}) {
  const response = await fetch(path, { credentials: "include", ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    // The server sends { errors: { field: "message" } } for bad input.
    const error = new Error(
      Object.values(data.errors || {})[0] || "Request failed",
    );
    error.fieldErrors = data.errors || {};
    error.status = response.status;
    throw error;
  }
  return data;
}

function postJson(path, body) {
  return request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** Create an account and log in. Returns { user: { id, name, email } }. */
export function register(name, email, password) {
  return postJson("/api/auth/register", { name, email, password });
}

/** Log in with email + password. Returns { user }. */
export function login(email, password) {
  return postJson("/api/auth/login", { email, password });
}

/** Log out (server deletes the session and clears the cookie). */
export function logout() {
  return request("/api/auth/logout", { method: "POST" });
}

/** Who is logged in? Returns { user }, or throws with status 401. */
export function fetchMe() {
  return request("/api/auth/me");
}

/** POST one household to the simulator + ML model (login required). */
export function predict(inputs) {
  return postJson("/api/predict", inputs);
}

/** GET the logged-in user's saved calculations (login required). */
export function fetchHistory() {
  return request("/api/history");
}

/** GET honest ML metrics (JS model holdout vs corrected Python paper values). */
export function fetchModelInfo() {
  return request("/api/model-info");
}
