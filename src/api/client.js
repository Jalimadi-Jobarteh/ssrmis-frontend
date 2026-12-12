// THE ONLY PLACE THAT TALKS TO THE BACKEND.
// Every screen calls functions from src/api/*.js, which call request() below.
//
// What request() takes care of, so screens do not have to:
//   - the address (VITE_API_URL, default "/api")
//   - sending the login cookie (credentials: "include")
//   - sending the CSRF token on every write
//   - turning every failure into ONE kind of error (ApiError) with a message safe to show
//   - noticing an expired session and telling the app (so it can go back to the login screen)
//
// Nothing is ever written to localStorage/sessionStorage. The CSRF token lives in memory only.

export const API_BASE = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");

let csrfToken = null;
export const setCsrfToken = (t) => { csrfToken = t; };

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = "ApiError";
    this.status = status; // HTTP status, or 0 when the server could not be reached
    this.code = code;
    this.details = details;
  }
}

const NETWORK_MESSAGE = "Cannot reach the server. Check your internet connection and try again.";
const GENERIC_MESSAGE = "Something went wrong. Please try again.";
// 401 on these paths is a normal answer ("wrong password", "not logged in yet"), not an expired session.
const AUTH_PATHS = ["/auth/login", "/auth/me", "/auth/logout", "/auth/register", "/auth/verify-email", "/auth/resend-verification"];

function buildUrl(path, query) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
  const qs = params.toString();
  return `${API_BASE}${path}${qs ? `?${qs}` : ""}`;
}

export async function request(method, path, { body, query, form } = {}) {
  const headers = { Accept: "application/json" };
  let payload;
  if (form) payload = form; // the browser sets the multipart header (with its boundary) itself
  else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
  if (method !== "GET" && csrfToken) headers["X-CSRF-Token"] = csrfToken;

  let res;
  try {
    res = await fetch(buildUrl(path, query), { method, headers, body: payload, credentials: "include" });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", NETWORK_MESSAGE);
  }

  let json = null;
  try { json = await res.json(); } catch { /* the proxy or server answered with something that is not JSON */ }

  if (res.ok) return json ?? {};

  const err = json?.error;
  const apiError = new ApiError(
    res.status,
    err?.code ?? (res.status >= 500 ? "SERVER_ERROR" : "REQUEST_FAILED"),
    err?.message ?? (res.status >= 500 ? "The server had a problem. Please try again in a moment." : GENERIC_MESSAGE),
    err?.details,
  );
  if (res.status === 401 && !AUTH_PATHS.includes(path)) onUnauthorized(apiError);
  throw apiError;
}

export const api = {
  get: (path, query) => request("GET", path, { query }),
  post: (path, body) => request("POST", path, { body }),
  patch: (path, body) => request("PATCH", path, { body }),
  postForm: (path, form) => request("POST", path, { form }),
};
