import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Integration tests: the REAL React app talks to the REAL backend and PostgreSQL.
// Needs: PostgreSQL running, a database whose name ends in _test, and `npm install` done in ../backend.
//   npm run test:e2e
export const E2E_PORT = 5099;
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    environmentOptions: { jsdom: { url: "http://localhost:5173/" } },
    include: ["tests/e2e/**/*.e2e.test.jsx"],
    setupFiles: ["./tests/setup.js"],
    globalSetup: ["./tests/e2e/globalSetup.js"],
    fileParallelism: false,
    testTimeout: 60000,
    hookTimeout: 60000,
    css: false,
    env: { VITE_API_URL: `http://localhost:${E2E_PORT}/api` },
  },
});
