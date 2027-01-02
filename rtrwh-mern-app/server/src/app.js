/**
 * index.js — the Express server (the Express + Node backend lives here).
 *
 * Routes:
 *   GET  /api/health         -> is the server alive? is MySQL connected?
 *   GET  /api/model-info     -> honest ML metrics (JS model vs Python paper)
 *   POST /api/auth/register  -> create account + log in (session cookie)
 *   POST /api/auth/login     -> log in (session cookie)
 *   POST /api/auth/logout    -> log out (delete session, clear cookie)
 *   GET  /api/auth/me        -> the logged-in user, or 401
 *   POST /api/predict        -> simulator + ML result for one household;
 *                               login required, saved to that user's history
 *   GET  /api/history        -> the logged-in user's saved calculations
 *
 * On Render this same server also serves the built React app from
 * client/dist. On Vercel, api/index.js exports this app as a serverless
 * function and Vercel serves the React build as static files.
 *
 * Run locally:  npm run dev   (from the project root — starts client+server)
 *               npm start     (production: serves the built client)
 */
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import {
  buildClearSessionCookie,
  buildSessionCookie,
  DUMMY_PASSWORD_HASH,
  generateSessionToken,
  hashPassword,
  sessionTokenFromRequest,
  validateLoginPayload,
  validateRegisterPayload,
  verifyPassword,
} from "./auth.js";
import {
  createSession,
  createUser,
  deleteSession,
  findUserByEmail,
  findUserBySessionToken,
} from "./authRepository.js";
import { connectDb, isDbConnected } from "./db.js";
import { getModels, modelInfo, predictMlEstimates } from "./mlModel.js";
import { listCalculations, saveCalculation } from "./calculationsRepository.js";
import { simulate, trainingRangeWarnings } from "./simulator.js";
import { validatePayload } from "./validation.js";

// Load environment variables from the project-root .env (PORT, MYSQL_URL).
const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
dotenv.config({ path: join(rootDir, ".env") });
dotenv.config(); // also allow a server/.env if someone prefers it there

const app = express();
// credentials:true lets the browser send the session cookie. In production
// the client is same-origin anyway; this mainly helps local development.
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

// Connect to MySQL once, lazily. On Vercel each serverless instance runs
// this on its first API request; locally index.js also triggers it at boot.
let dbPromise = null;
export function ensureDb() {
  if (!dbPromise) dbPromise = connectDb();
  return dbPromise;
}
app.use("/api", async (req, res, next) => { await ensureDb(); next(); });

const PIN_NOTE =
  "PIN code is recorded as a label only. Live PIN-code lookup and live IMD " +
  "rainfall, CGWB groundwater and SoilGrids soil data are not integrated " +
  "yet, so rainfall and site values are entered manually.";

const DISCLAIMER =
  "Preliminary advisory only. Results come from a simplified monthly " +
  "water-balance simulation and ML models trained on synthetic " +
  "(computer-generated) data, not field measurements. This is not a " +
  "construction design — confirm roof structure, plumbing, water quality, " +
  "soil infiltration and local rules with a qualified professional before " +
  "installing anything.";

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", database_connected: isDbConnected() });
});

app.get("/api/model-info", (req, res) => {
  // First call trains the forests (a few seconds); later calls are instant.
  res.json(modelInfo());
});

// ---------------------------------------------------------------------------
// Auth. Accounts and sessions live in MySQL, so without a database login is
// impossible: register/login answer 503, and protected routes answer 401
// explaining that a database is required for login.
// ---------------------------------------------------------------------------

const DB_REQUIRED_MESSAGE =
  "A database is required for login, but none is connected (MYSQL_URL is not set).";

function requireDatabaseForAuth(req, res, next) {
  if (!isDbConnected()) {
    return res.status(503).json({ errors: { auth: DB_REQUIRED_MESSAGE } });
  }
  return next();
}

// Create a session row + set the httpOnly cookie, then return the user.
async function startSession(req, res, user) {
  const token = generateSessionToken();
  await createSession(user.id, token);
  res.setHeader("Set-Cookie", buildSessionCookie(req, token));
  return res.json({ user });
}

// Middleware for routes that need a logged-in user. Sets req.user.
async function requireAuth(req, res, next) {
  if (!isDbConnected()) {
    return res.status(401).json({ errors: { auth: DB_REQUIRED_MESSAGE } });
  }
  try {
    const user = await findUserBySessionToken(sessionTokenFromRequest(req));
    if (!user) {
      return res.status(401).json({ errors: { auth: "Please log in first." } });
    }
    req.user = user;
    return next();
  } catch (err) {
    console.error("Session check failed:", err.message);
    return res.status(500).json({ errors: { auth: "Could not check your login. Try again." } });
  }
}

app.post("/api/auth/register", requireDatabaseForAuth, async (req, res) => {
  const { values, errors } = validateRegisterPayload(req.body);
  if (Object.keys(errors).length > 0) return res.status(400).json({ errors });
  try {
    const passwordHash = await hashPassword(values.password);
    const user = await createUser({
      name: values.name,
      email: values.email,
      passwordHash,
    });
    return await startSession(req, res, user);
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY" || err.errno === 1062) {
      return res.status(409).json({
        errors: { email: "An account with this email already exists. Try logging in." },
      });
    }
    console.error("Register failed:", err.message);
    return res.status(500).json({ errors: { auth: "Could not create your account. Try again." } });
  }
});

app.post("/api/auth/login", requireDatabaseForAuth, async (req, res) => {
  const { values, errors } = validateLoginPayload(req.body);
  if (Object.keys(errors).length > 0) return res.status(400).json({ errors });
  try {
    const row = await findUserByEmail(values.email);
    // Verify against a dummy hash when the email is unknown, so the reply
    // (and its timing) never reveals whether an email is registered.
    const passwordOk = await verifyPassword(
      values.password,
      row ? row.password_hash : DUMMY_PASSWORD_HASH,
    );
    if (!row || !passwordOk) {
      return res.status(401).json({ errors: { auth: "Invalid email or password." } });
    }
    return await startSession(req, res, {
      id: Number(row.id),
      name: row.name,
      email: row.email,
    });
  } catch (err) {
    console.error("Login failed:", err.message);
    return res.status(500).json({ errors: { auth: "Could not log you in. Try again." } });
  }
});

app.post("/api/auth/logout", async (req, res) => {
  // Always clear the cookie, even without a database.
  res.setHeader("Set-Cookie", buildClearSessionCookie(req));
  if (isDbConnected()) {
    try {
      await deleteSession(sessionTokenFromRequest(req));
    } catch (err) {
      console.error("Logout session delete failed:", err.message);
    }
  }
  return res.json({ ok: true });
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.post("/api/predict", requireAuth, async (req, res) => {
  const { values, errors } = validatePayload(req.body);
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ errors });
  }

  const simulator = simulate(values);
  const mlEstimates = predictMlEstimates(values);

  // Save to this user's history in MySQL. A save failure must NEVER fail
  // the prediction itself — the user still gets their result.
  let saved = false;
  try {
    await saveCalculation({
      userId: req.user.id,
      inputs: values,
      simulator,
      ml_estimates: mlEstimates,
    });
    saved = true;
  } catch (err) {
    console.error("Could not save calculation:", err.message);
  }

  return res.json({
    inputs: values,
    pin_note: PIN_NOTE,
    warnings: trainingRangeWarnings(values),
    simulator,
    ml_estimates: mlEstimates,
    saved_to_history: saved,
    disclaimer: DISCLAIMER,
  });
});

app.get("/api/history", requireAuth, async (req, res) => {
  try {
    const history = await listCalculations(req.user.id, 20);
    return res.json({ history });
  } catch (err) {
    console.error("Could not read history:", err.message);
    return res.json({ history: [], note: "History could not be loaded right now." });
  }
});

// Unknown API routes should answer JSON, not the React page.
app.use("/api", (req, res) => {
  res.status(404).json({ errors: { route: `No such API route: ${req.method} ${req.originalUrl}` } });
});

// Production: serve the built React app (client/dist) from this server.
// The last handler is the SPA fallback — any non-API URL returns index.html
// so React can handle the page.
const clientDist = join(rootDir, "client", "dist");
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.use((req, res) => res.sendFile(join(clientDist, "index.html")));
} else {
  app.get("/", (req, res) => {
    res.send("API is running. Build the client with `npm run build`, or use `npm run dev` for development.");
  });
}

// Malformed JSON bodies get a friendly 400 instead of an HTML error page.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ errors: { body: "Request body must be valid JSON." } });
  }
  console.error(err);
  return res.status(500).json({ errors: { server: "Something went wrong on the server." } });
});


export default app;
