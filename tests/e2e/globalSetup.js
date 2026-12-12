// Before the integration tests: rebuild the test database and start the REAL backend on port 5099.
import fs from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { BACKEND_DIR, WORK_DIR, SERVER_LOG, STORAGE_DIR, PORT, DATABASE_URL } from "./paths.js";

let server;

export async function setup() {
  fs.rmSync(WORK_DIR, { recursive: true, force: true });
  fs.mkdirSync(WORK_DIR, { recursive: true });
  const env = { ...process.env, E2E_DATABASE_URL: DATABASE_URL };

  execFileSync("node", ["scripts/e2e.mjs", "reset"], { cwd: BACKEND_DIR, env, stdio: "inherit" });

  const log = fs.openSync(SERVER_LOG, "a");
  server = spawn("node", ["src/server.js"], {
    cwd: BACKEND_DIR,
    stdio: ["ignore", log, log],
    env: {
      ...env, NODE_ENV: "development", PORT: String(PORT), DATABASE_URL, LOG_LEVEL: "warn",
      FRONTEND_URL: "http://localhost:5173", MAIL_DRIVER: "console", STORAGE_DRIVER: "local", STORAGE_LOCAL_DIR: STORAGE_DIR,
      REQUIRE_EMAIL_VERIFICATION: "true", ALLOWED_EMAIL_DOMAINS: "", LOGIN_RATE_MAX: "1000", AUTH_RATE_MAX: "1000", API_RATE_MAX: "100000",
    },
  });

  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`http://localhost:${PORT}/api/health`); if (r.ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Backend did not start. See " + SERVER_LOG);
}

export async function teardown() {
  server?.kill("SIGTERM");
}
