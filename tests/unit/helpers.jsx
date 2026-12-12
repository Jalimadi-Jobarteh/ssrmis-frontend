import { vi } from "vitest";

// A scripted stand-in for the server. Routes are keyed "METHOD /path" and return [status, body].
// Every call is recorded in `calls` so tests can check URLs, headers and bodies.
export function mockServer(routes) {
  const calls = [];
  globalThis.fetch = vi.fn(async (url, init = {}) => {
    const u = new URL(url, "http://localhost:5173");
    const method = (init.method ?? "GET").toUpperCase();
    const path = u.pathname.replace(/^\/api/, "");
    calls.push({ method, path, query: Object.fromEntries(u.searchParams), headers: init.headers ?? {}, body: init.body, credentials: init.credentials });
    const handler = routes[`${method} ${path}`];
    if (!handler) return json(404, { error: { code: "NOT_FOUND", message: "no such mock route" } });
    const out = typeof handler === "function" ? await handler({ method, path, query: Object.fromEntries(u.searchParams), body: init.body }) : handler;
    if (out instanceof Error) throw out; // simulate the network being down
    return json(...out);
  });
  return { calls, find: (method, path) => calls.filter((c) => c.method === method && c.path === path) };
}

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
export const ok = (data, extra = {}) => [200, { data, ...extra }];
export const fail = (status, code, message) => [status, { error: { code, message } }];
export const networkDown = () => new TypeError("Failed to fetch");

export const student = { id: "u-student", name: "Fatou Student", email: "f@x.test", role: "STUDENT", departmentId: null, department: null, isActive: true, emailVerified: true };
export const staff = { id: "u-staff", name: "Ebrima Registry", email: "e@x.test", role: "STAFF", departmentId: 1, department: { id: 1, name: "Registry" }, isActive: true, emailVerified: true };
export const admin = { id: "u-admin", name: "Admin User", email: "a@x.test", role: "ADMIN", departmentId: null, department: null, isActive: true, emailVerified: true };

export const meRoute = (user) => ok({ user, csrfToken: "csrf-abc" });
export const page = (data, p = 1, totalPages = 1) => ok(data, { pagination: { page: p, pageSize: 20, total: data.length, totalPages } });

export function requestDetail(over = {}) {
  return {
    id: 7, reference: "SSR-000007", status: "SUBMITTED", details: "Need my transcript.", createdAt: "2026-11-18T10:00:00Z", updatedAt: "2026-11-18T10:00:00Z",
    service: { id: 1, name: "Transcript request" }, department: { id: 1, name: "Registry" }, student: { id: "u-student", name: "Fatou Student", email: "f@x.test" },
    assignedStaff: null, documents: [], comments: [],
    history: [{ id: 1, fromStatus: null, toStatus: "SUBMITTED", note: null, createdAt: "2026-11-18T10:00:00Z", changedBy: { id: "u-student", name: "Fatou Student", role: "STUDENT" } }],
    actions: { allowedStatuses: [], canComment: false, canUploadDocument: false, canReopen: false },
    ...over,
  };
}
export const listItem = (over = {}) => ({ id: 7, reference: "SSR-000007", status: "SUBMITTED", details: "Need my transcript.", service: { id: 1, name: "Transcript request" }, department: { id: 1, name: "Registry" }, student: { id: "u-student", name: "Fatou Student" }, createdAt: "2026-11-18T10:00:00Z", ...over });
