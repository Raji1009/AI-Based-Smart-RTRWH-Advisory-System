/**
 * Calculation.js — the MongoDB "shape" of one saved calculation (Mongoose).
 *
 * Every time a user presses Calculate and a database is connected, we save
 * one document like this. The History section in the React app reads them
 * back with GET /api/history. If no database is connected, nothing is saved
 * and the app still works normally.
 */
import mongoose from "mongoose";

const calculationSchema = new mongoose.Schema({
  inputs: { type: mongoose.Schema.Types.Mixed, required: true },
  simulator: { type: mongoose.Schema.Types.Mixed, required: true },
  ml_estimates: { type: mongoose.Schema.Types.Mixed, required: true },
  createdAt: { type: Date, default: Date.now },
});

export const Calculation = mongoose.model("Calculation", calculationSchema);
