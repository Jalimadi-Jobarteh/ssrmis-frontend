import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { configure } from "@testing-library/react";
import { BACKEND_DIR, SERVER_LOG, DATABASE_URL } from "./paths.js";

configure({ asyncUtilTimeout: 10000 });
export const PASSWORD = "E2e-Test-Pass-1";

// The tests run in Node, which (unlike a browser) has no cookie jar. This tiny stand-in does what
// the browser does: remember cookies the server sets and send them back. It also sends the Origin
// header a browser would, and encodes jsdom FormData (files) as real multipart bytes.
// It changes NOTHING about what the app sends: the React code and API client are used unmodified.
const jar = new Map();
export const resetCookies = () => jar.clear();
export const cookieNames = () => [...jar.keys()];
const realFetch = globalThis.fetch;

async function multipart(form) {
  const boundary = "----e2e" + Math.random().toString(16).slice(2);
  const parts = [];
  for (const [name, value] of form.entries()) {
    if (typeof value === "string") parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
    else parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"; filename="${value.name}"\r\nContent-Type: ${value.type || "application/octet-stream"}\r\n\r\n`), Buffer.from(await value.arrayBuffer()), Buffer.from("\r\n"));
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  return { body: Buffer.concat(parts), contentType: `multipart/form-data; boundary=${boundary}` };
}

export function installBrowserLikeFetch() {
  globalThis.fetch = async (url, init = {}) => {
    const headers = { ...(init.headers ?? {}), Origin: "http://localhost:5173" };
    let body = init.body;
    if (typeof FormData !== "undefined" && body instanceof FormData) {
      const m = await multipart(body);
      body = m.body; headers["Content-Type"] = m.contentType;
    }
    if (jar.size) headers.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
    const res = await realFetch(url, { ...init, headers, body, redirect: "manual" });
    for (const line of res.headers.getSetCookie?.() ?? []) {
      const [pair, ...attrs] = line.split(";");
      const eq = pair.indexOf("=");
      const name = pair.slice(0, eq).trim(), value = pair.slice(eq + 1).trim();
      const expired = value === "" || attrs.some((a) => /^\s*Max-Age=0/i.test(a) || /^\s*Expires=.*1970/i.test(a));
      if (expired) jar.delete(name); else jar.set(name, value);
    }
    return res;
  };
}

// ---- looking at the database directly, to prove the UI really persisted something ----
export function sql(query) {
  const out = execFileSync("node", ["scripts/e2e.mjs", "query", query], { cwd: BACKEND_DIR, env: { ...process.env, E2E_DATABASE_URL: DATABASE_URL }, encoding: "utf8" });
  return JSON.parse(out.trim().split("\n").pop());
}
export const one = (query) => sql(query)[0];

// ---- the "inbox": the backend's console mail driver prints emails to its log ----
export const serverLog = () => fs.readFileSync(SERVER_LOG, "utf8");
export function emailsTo(address) {
  return serverLog().split("--- EMAIL").filter((b) => b.includes(`To: ${address}`));
}
export function verificationToken(address) {
  const mails = emailsTo(address).filter((m) => m.includes("verify-email?token="));
  if (!mails.length) throw new Error("no verification email for " + address);
  return decodeURIComponent(mails.at(-1).match(/verify-email\?token=([^\s]+)/)[1]);
}
