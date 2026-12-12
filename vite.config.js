import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Vite is the tool that runs and builds the project. These two plugins add React and Tailwind.
//
// The React app always calls the API at the SAME address it was loaded from ("/api/..."),
// so the browser treats app and API as one website (first-party cookies, no CORS).
//   - while developing, Vite's dev server forwards /api to the backend below
//   - in production, a Vercel rewrite will forward /api to the backend (Phase 7)
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const proxy = { "/api": { target: env.VITE_DEV_API_TARGET || "http://localhost:5000" } };
  return { plugins: [react(), tailwindcss()], server: { proxy }, preview: { proxy } };
});
