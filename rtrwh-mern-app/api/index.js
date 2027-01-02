/**
 * api/index.js — Vercel serverless entry point.
 * Vercel turns this file into one serverless function; vercel.json rewrites
 * every /api/* request to it, and the Express app routes them as usual.
 */
import app from "../server/src/app.js";

export default app;
