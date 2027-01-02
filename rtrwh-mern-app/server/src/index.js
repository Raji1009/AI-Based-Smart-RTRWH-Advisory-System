/**
 * index.js — the Express server (the "E" and "N" of MERN live here).
 *
 * Routes:
 *   GET  /api/health      -> is the server alive? is MongoDB connected?
 *   GET  /api/model-info  -> honest ML metrics (JS model vs Python paper)
 *   POST /api/predict     -> simulator + ML result for one household;
 *                            saves to MongoDB when connected
 *   GET  /api/history     -> recent saved calculations (or [] without a DB)
 *
 * In production this same server also serves the built React app from
 * client/dist, so one free Render web service hosts everything.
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
import { connectDb, isDbConnected } from "./db.js";
import { getModels, modelInfo, predictMlEstimates } from "./mlModel.js";
import { Calculation } from "./models/Calculation.js";
import { simulate, trainingRangeWarnings } from "./simulator.js";
import { validatePayload } from "./validation.js";

// Load environment variables from the project-root .env (PORT, MONGODB_URI).
const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
dotenv.config({ path: join(rootDir, ".env") });
dotenv.config(); // also allow a server/.env if someone prefers it there

const app = express();
app.use(cors());
app.use(express.json());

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

app.post("/api/predict", async (req, res) => {
  const { values, errors } = validatePayload(req.body);
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ errors });
  }

  const simulator = simulate(values);
  const mlEstimates = predictMlEstimates(values);

  // Save to MongoDB when connected. A save failure must NEVER fail the
  // prediction itself — the user still gets their result.
  let saved = false;
  if (isDbConnected()) {
    try {
      await Calculation.create({
        inputs: values,
        simulator,
        ml_estimates: mlEstimates,
      });
      saved = true;
    } catch (err) {
      console.error("Could not save calculation:", err.message);
    }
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

app.get("/api/history", async (req, res) => {
  if (!isDbConnected()) {
    return res.json({
      history: [],
      note: "No database connected (MONGODB_URI is not set), so calculation history is not being saved.",
    });
  }
  try {
    const history = await Calculation.find()
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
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

const PORT = Number(process.env.PORT) || 5000;

connectDb().finally(() => {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
    // Warm up the ML models in the background so the first user calculation
    // is fast. Training blocks the event loop for a few seconds, which is
    // fine at startup; predictions afterwards reuse the cached models.
    setTimeout(() => {
      try { getModels(); } catch (err) { console.error("ML warm-up failed:", err); }
    }, 100);
  });
});
