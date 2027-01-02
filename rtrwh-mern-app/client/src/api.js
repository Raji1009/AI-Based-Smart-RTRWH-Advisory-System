/**
 * api.js — all communication between React (frontend) and Express (backend)
 * lives in this one small file, so the components stay clean.
 *
 * In development Vite proxies /api to http://localhost:5000.
 * In production Express serves this built client, so /api is same-origin.
 */

async function request(path, options) {
  const response = await fetch(path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    // The server sends { errors: { field: "message" } } for bad input.
    const error = new Error("Request failed");
    error.fieldErrors = data.errors || {};
    error.status = response.status;
    throw error;
  }
  return data;
}

/** POST one household to the simulator + ML model. */
export function predict(inputs) {
  return request("/api/predict", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(inputs),
  });
}

/** GET recent saved calculations (empty list when no database is connected). */
export function fetchHistory() {
  return request("/api/history");
}

/** GET honest ML metrics (JS model holdout vs corrected Python paper values). */
export function fetchModelInfo() {
  return request("/api/model-info");
}
