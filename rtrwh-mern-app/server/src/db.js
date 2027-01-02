/**
 * db.js — optional MongoDB connection.
 *
 * The app must work with NO database (for example while learning locally, or
 * before you create a MongoDB Atlas account), so we only connect when the
 * MONGODB_URI environment variable is set. If connecting fails we log it and
 * keep running — predictions never depend on the database.
 */
import mongoose from "mongoose";

let connected = false;

export async function connectDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.log("MONGODB_URI not set — running without a database (history saving disabled).");
    return false;
  }
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    connected = true;
    console.log("Connected to MongoDB.");
  } catch (err) {
    connected = false;
    console.error("MongoDB connection failed (app continues without history):", err.message);
  }
  return connected;
}

export function isDbConnected() {
  return connected && mongoose.connection.readyState === 1;
}
