import { describe, it, expect, vi, beforeEach } from "vitest";
import { request, api, ApiError, setCsrfToken, setUnauthorizedHandler, API_BASE } from "../../src/api/client";
import { mockServer, ok, fail, networkDown } from "./helpers.jsx";

beforeEach(() => { setCsrfToken(null); setUnauthorizedHandler(() => {}); });

describe("API client", () => {
  it("sends the cookie (credentials) and builds query strings, skipping empty values", async () => {
    const s = mockServer({ "GET /requests/my": ok([]) });
    await api.get("/requests/my", { page: 2, q: "", status: undefined, x: "a b" });
    expect(s.calls[0]).toMatchObject({ method: "GET", path: "/requests/my", credentials: "include", query: { page: "2", x: "a b" } });
    expect(Object.keys(s.calls[0].query)).not.toContain("q");
  });

  it("sends the CSRF token on writes but not on reads, and keeps it in memory only", async () => {
    const s = mockServer({ "GET /a": ok({}), "POST /a": ok({}), "PATCH /a": ok({}) });
    setCsrfToken("tok-123");
    await api.get("/a"); await api.post("/a", {}); await api.patch("/a", {});
    expect(s.calls[0].headers["X-CSRF-Token"]).toBeUndefined();
    expect(s.calls[1].headers["X-CSRF-Token"]).toBe("tok-123");
    expect(s.calls[2].headers["X-CSRF-Token"]).toBe("tok-123");
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it("sends JSON bodies with a JSON content type and form data WITHOUT forcing a content type", async () => {
    const s = mockServer({ "POST /j": ok({}), "POST /f": ok({}) });
    await api.post("/j", { a: 1 });
    expect(s.calls[0].headers["Content-Type"]).toBe("application/json");
    expect(s.calls[0].body).toBe('{"a":1}');
    const form = new FormData(); form.append("x", "1");
    await api.postForm("/f", form);
    expect(s.calls[1].headers["Content-Type"]).toBeUndefined();
    expect(s.calls[1].body).toBe(form);
  });

  it("turns a network failure into a friendly ApiError with status 0", async () => {
    mockServer({ "GET /a": () => networkDown() });
    const err = await api.get("/a").catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 0, code: "NETWORK_ERROR" });
    expect(err.message).toMatch(/Cannot reach the server/);
  });

  it("surfaces the server's error code and message", async () => {
    mockServer({ "POST /a": fail(409, "INVALID_TRANSITION", "A request that is Submitted cannot be moved.") });
    const err = await api.post("/a", {}).catch((e) => e);
    expect(err).toMatchObject({ status: 409, code: "INVALID_TRANSITION", message: "A request that is Submitted cannot be moved." });
  });

  it("copes with non-JSON answers such as a proxy's HTML error page", async () => {
    globalThis.fetch = vi.fn(async () => new Response("<html>Bad Gateway</html>", { status: 502 }));
    const err = await api.get("/a").catch((e) => e);
    expect(err).toMatchObject({ status: 502, code: "SERVER_ERROR" });
    expect(err.message).not.toMatch(/html|Bad Gateway/i);
  });

  it("calls the session-expired handler on a 401 from a normal call, but not for login/me/register", async () => {
    const handler = vi.fn(); setUnauthorizedHandler(handler);
    mockServer({
      "GET /requests/my": fail(401, "SESSION_EXPIRED", "Your session has expired."),
      "POST /auth/login": fail(401, "INVALID_CREDENTIALS", "Wrong email or password."),
      "GET /auth/me": fail(401, "UNAUTHENTICATED", "Please log in."),
    });
    await api.get("/requests/my").catch(() => {});
    expect(handler).toHaveBeenCalledTimes(1);
    await api.post("/auth/login", {}).catch(() => {});
    await api.get("/auth/me").catch(() => {});
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("uses /api on the same address by default (so the browser treats app and API as one site)", () => {
    expect(API_BASE).toBe("/api");
  });
});
