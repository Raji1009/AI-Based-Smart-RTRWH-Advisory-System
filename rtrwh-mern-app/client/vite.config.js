import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In development the React app runs on http://localhost:5173 and the Express
// API on http://localhost:5000. The proxy below forwards /api calls to
// Express, so the frontend code can simply fetch("/api/predict") in both
// development and production (where Express serves the built client itself).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:5000",
    },
  },
});
