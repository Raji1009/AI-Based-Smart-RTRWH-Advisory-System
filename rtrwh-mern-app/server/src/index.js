/**
 * index.js — local/Render entry point: start the Express app as a normal
 * long-running server. (On Vercel, api/index.js exports the same app as a
 * serverless function instead — no listen() there.)
 */
import app, { ensureDb } from "./app.js";
import { getModels } from "./mlModel.js";

const PORT = Number(process.env.PORT) || 5000;

ensureDb().finally(() => {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
    // Warm up the ML models so the first user calculation is fast.
    setTimeout(() => {
      try { getModels(); } catch (err) { console.error("ML warm-up failed:", err); }
    }, 100);
  });
});
