import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../src/App.jsx";
import { setCsrfToken, setUnauthorizedHandler } from "../../src/api/client";
import { mockServer, ok, fail, networkDown, meRoute, page, student, staff, admin, requestDetail, listItem } from "./helpers.jsx";

beforeEach(() => { setCsrfToken(null); setUnauthorizedHandler(() => {}); window.history.replaceState({}, "", "/"); });
const user = () => userEvent.setup();

describe("start-up and session restoration", () => {
  it("restores a valid session after a refresh and shows the role's tabs with real data; nothing is stored in the browser", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    mockServer({ "GET /auth/me": meRoute(student), "GET /requests/my": page([listItem({ id: 3, details: "Transcript for visa" })]) });
    render(<App />);
    expect(screen.getByText(/Checking your session/)).toBeInTheDocument();
    expect(await screen.findByText(/Transcript for visa/)).toBeInTheDocument();
    expect(screen.getByText(/Fatou Student \(student\)/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "My requests" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New request" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Dashboard" })).not.toBeInTheDocument();
    expect(setItem).not.toHaveBeenCalled();
    expect(localStorage.length + sessionStorage.length).toBe(0);
  });

  it("shows the login form when there is no valid session", async () => {
    mockServer({ "GET /auth/me": fail(401, "UNAUTHENTICATED", "Please log in."), "GET /config": ok({ allowedEmailDomains: [] }) });
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
  });

  it("shows a retry screen (NOT the login form) when the server cannot be reached, and recovers on retry", async () => {
    let down = true;
    mockServer({ "GET /auth/me": () => (down ? networkDown() : meRoute(student)), "GET /requests/my": page([]) });
    render(<App />);
    expect(await screen.findByText(/Cannot reach the server/)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Log in" })).not.toBeInTheDocument();
    down = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/You have no requests yet/)).toBeInTheDocument();
  });

  it("returns to the login screen with an explanation when the session expires during use", async () => {
    mockServer({ "GET /auth/me": meRoute(student), "GET /requests/my": fail(401, "SESSION_EXPIRED", "Your session has expired. Please log in again."), "GET /config": ok({ allowedEmailDomains: [] }) });
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(screen.getByText(/Your session has expired/)).toBeInTheDocument();
  });

  it("shows list errors with a working 'Try again'", async () => {
    let fails = true;
    mockServer({ "GET /auth/me": meRoute(student), "GET /requests/my": () => (fails ? fail(500, "INTERNAL_ERROR", "Something went wrong on our side. Please try again.") : page([listItem()])) });
    render(<App />);
    expect(await screen.findByText(/Something went wrong on our side/)).toBeInTheDocument();
    fails = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/Transcript request/)).toBeInTheDocument();
  });

  it("log out calls the server, and a failed logout keeps the user signed in with an error", async () => {
    let down = true;
    const s = mockServer({ "GET /auth/me": meRoute(student), "GET /requests/my": page([]), "POST /auth/logout": () => (down ? networkDown() : ok({ loggedOut: true })), "GET /config": ok({ allowedEmailDomains: [] }) });
    render(<App />);
    await screen.findByText(/You have no requests yet/);
    await user().click(screen.getByRole("button", { name: "Log out" }));
    expect(await screen.findByText(/Cannot reach the server/)).toBeInTheDocument();
    expect(screen.getByText(/Fatou Student/)).toBeInTheDocument();
    down = false;
    await user().click(screen.getByRole("button", { name: "Log out" }));
    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(s.find("POST", "/auth/logout")[0].headers["X-CSRF-Token"]).toBe("csrf-abc");
  });
});

describe("login and registration screens", () => {
  const loggedOut = (extra = {}) => mockServer({ "GET /auth/me": fail(401, "UNAUTHENTICATED", "x"), "GET /config": ok({ allowedEmailDomains: [] }), ...extra });

  it("has NO passwordless demo login buttons", async () => {
    loggedOut(); render(<App />);
    await screen.findByRole("heading", { name: "Log in" });
    expect(screen.queryByText(/demo/i)).not.toBeInTheDocument();
    for (const name of [/^student$/i, /registry staff/i, /finance staff/i, /ict staff/i, /administrator/i]) expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  });

  it("logs in through the server and lands on the role's first tab", async () => {
    const s = loggedOut({ "POST /auth/login": ok({ user: staff, csrfToken: "t" }), "GET /staff/requests": page([listItem({ details: "Staff sees this" })]) });
    render(<App />);
    const u = user();
    await u.type(await screen.findByLabelText("Email"), "  E@X.test ");
    await u.type(screen.getByLabelText("Password"), "Some-password-1");
    await u.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByText(/Staff sees this/)).toBeInTheDocument();
    expect(JSON.parse(s.find("POST", "/auth/login")[0].body)).toEqual({ email: "e@x.test", password: "Some-password-1" });
    expect(screen.getByText(/Ebrima Registry \(staff, Registry\)/)).toBeInTheDocument();
  });

  it("shows the server's message for a wrong password and stays on the form", async () => {
    loggedOut({ "POST /auth/login": fail(401, "INVALID_CREDENTIALS", "Wrong email or password.") });
    render(<App />);
    const u = user();
    await u.type(await screen.findByLabelText("Email"), "a@b.co");
    await u.type(screen.getByLabelText("Password"), "x");
    await u.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong email or password.");
    expect(screen.queryByRole("button", { name: /Resend/ })).not.toBeInTheDocument();
  });

  it("offers to resend the verification email when the account is not verified yet", async () => {
    const s = loggedOut({
      "POST /auth/login": fail(403, "EMAIL_NOT_VERIFIED", "Please confirm your email address first."),
      "POST /auth/resend-verification": [202, { data: { message: "sent" } }],
    });
    render(<App />);
    const u = user();
    await u.type(await screen.findByLabelText("Email"), "new@b.co");
    await u.type(screen.getByLabelText("Password"), "Some-password-1");
    await u.click(screen.getByRole("button", { name: "Log in" }));
    await u.click(await screen.findByRole("button", { name: "Resend verification email" }));
    expect(await screen.findByText(/new email has been sent/)).toBeInTheDocument();
    expect(JSON.parse(s.find("POST", "/auth/resend-verification")[0].body)).toEqual({ email: "new@b.co" });
  });

  it("registration asks for a confirmed password, checks it BEFORE calling the server, then explains the verification email", async () => {
    const s = loggedOut({ "POST /auth/register": [201, { data: { user: { id: "n" }, verificationRequired: true } }] });
    render(<App />);
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Create a student account" }));
    await u.type(screen.getByLabelText("Full name"), "Aminata Jallow");
    await u.type(screen.getByLabelText("Email"), "aminata@example.com");
    await u.type(screen.getByLabelText("Password"), "Valid-pass-123");
    await u.type(screen.getByLabelText("Confirm password"), "Mismatch-pass-1");
    await u.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Passwords do not match.");
    expect(s.find("POST", "/auth/register")).toHaveLength(0);

    await u.clear(screen.getByLabelText("Confirm password"));
    await u.type(screen.getByLabelText("Confirm password"), "Valid-pass-123");
    await u.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("heading", { name: "Account created" })).toBeInTheDocument();
    expect(screen.getByText(/verification link to/)).toHaveTextContent("aminata@example.com");
    expect(JSON.parse(s.find("POST", "/auth/register")[0].body)).toEqual({ name: "Aminata Jallow", email: "aminata@example.com", password: "Valid-pass-123", confirmPassword: "Valid-pass-123" });
  });

  it("shows the allowed-domain hint from the server and blocks other domains instantly", async () => {
    const s = loggedOut({ "GET /config": ok({ allowedEmailDomains: ["utg.edu.gm"] }) });
    render(<App />);
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Create a student account" }));
    expect(await screen.findByText(/@utg.edu.gm/)).toBeInTheDocument();
    await u.type(screen.getByLabelText("Full name"), "Aminata Jallow");
    await u.type(screen.getByLabelText("Email"), "aminata@gmail.com");
    await u.type(screen.getByLabelText("Password"), "Valid-pass-123");
    await u.type(screen.getByLabelText("Confirm password"), "Valid-pass-123");
    await u.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/limited to these email domains/);
    expect(s.find("POST", "/auth/register")).toHaveLength(0);
  });

  it("surfaces server-side registration errors (e.g. duplicate email)", async () => {
    loggedOut({ "POST /auth/register": fail(409, "EMAIL_TAKEN", "That email is already registered.") });
    render(<App />);
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Create a student account" }));
    await u.type(screen.getByLabelText("Full name"), "Aminata Jallow");
    await u.type(screen.getByLabelText("Email"), "aminata@example.com");
    await u.type(screen.getByLabelText("Password"), "Valid-pass-123");
    await u.type(screen.getByLabelText("Confirm password"), "Valid-pass-123");
    await u.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That email is already registered.");
  });
});

describe("email verification page", () => {
  it("sends the token from the link exactly once and then offers login", async () => {
    window.history.replaceState({}, "", "/verify-email?token=" + "t".repeat(43));
    const s = mockServer({ "POST /auth/verify-email": ok({ verified: true }), "GET /auth/me": fail(401, "UNAUTHENTICATED", "x"), "GET /config": ok({ allowedEmailDomains: [] }) });
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Email verified" })).toBeInTheDocument();
    expect(s.find("POST", "/auth/verify-email")).toHaveLength(1);
    expect(JSON.parse(s.find("POST", "/auth/verify-email")[0].body)).toEqual({ token: "t".repeat(43) });
    await user().click(screen.getByRole("button", { name: "Go to log in" }));
    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/");
  });

  it("explains an invalid or expired link", async () => {
    window.history.replaceState({}, "", "/verify-email?token=" + "x".repeat(43));
    mockServer({ "POST /auth/verify-email": fail(400, "INVALID_OR_EXPIRED_TOKEN", "This verification link is invalid or has expired."), "GET /auth/me": fail(401, "U", "x"), "GET /config": ok({ allowedEmailDomains: [] }) });
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Could not verify your email" })).toBeInTheDocument();
    expect(screen.getByText(/invalid or has expired/)).toBeInTheDocument();
  });

  it("does not call the server when the link has no token", async () => {
    window.history.replaceState({}, "", "/verify-email");
    const s = mockServer({ "GET /auth/me": fail(401, "U", "x") });
    render(<App />);
    expect(await screen.findByText(/link is incomplete/)).toBeInTheDocument();
    expect(s.find("POST", "/auth/verify-email")).toHaveLength(0);
  });
});

describe("student: new request and request details", () => {
  const services = [{ id: 1, name: "Transcript request", department: { id: 1, name: "Registry" } }, { id: 5, name: "ICT support", department: { id: 3, name: "ICT" } }];
  const base = (extra = {}) => mockServer({ "GET /auth/me": meRoute(student), "GET /requests/my": page([]), "GET /services": ok(services), ...extra });
  const openNew = async (u) => { await u.click(await screen.findByRole("button", { name: "New request" })); await screen.findByRole("heading", { name: "Submit a request" }); };

  it("loads the services from the server and submits them as multipart form data with the file; the department comes from the server's answer", async () => {
    const s = base({ "POST /requests": [201, { data: requestDetail({ department: { id: 3, name: "ICT" } }) }] });
    render(<App />);
    const u = user(); await openNew(u);
    expect(screen.getByRole("option", { name: "ICT support" })).toBeInTheDocument();
    await u.selectOptions(screen.getByLabelText("Service"), "5");
    await u.type(screen.getByLabelText("Details"), "Wifi is not working");
    const file = new File(["%PDF-1.4"], "proof.pdf", { type: "application/pdf" });
    await u.upload(screen.getByLabelText(/Supporting document/), file);
    await u.click(screen.getByRole("button", { name: "Submit request" }));
    expect(await screen.findByText("Request submitted and sent to ICT")).toBeInTheDocument();
    const call = s.find("POST", "/requests")[0];
    expect(call.body).toBeInstanceOf(FormData);
    expect(call.body.get("serviceId")).toBe("5");
    expect(call.body.get("details")).toBe("Wifi is not working");
    expect(call.body.get("document").name).toBe("proof.pdf");
    expect(call.body.has("departmentId")).toBe(false); // the browser never chooses the department
    expect(call.headers["X-CSRF-Token"]).toBe("csrf-abc");
  });

  it("blocks wrong file types and empty details before contacting the server", async () => {
    const s = base();
    render(<App />);
    const u = userEvent.setup({ applyAccept: false }); // pretend the user chose "All files" in the file dialog
    await openNew(u);
    await u.click(screen.getByRole("button", { name: "Submit request" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Please describe your request.");
    await u.type(screen.getByLabelText("Details"), "Some real details");
    await u.upload(screen.getByLabelText(/Supporting document/), new File(["x"], "evil.exe", { type: "application/x-msdownload" }));
    await u.click(screen.getByRole("button", { name: "Submit request" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Only PDF, JPG or PNG files are allowed.");
    expect(s.find("POST", "/requests")).toHaveLength(0);
  });

  it("shows the server's rejection (e.g. file content check) and lets the user try again; button is disabled while sending", async () => {
    let release; const gate = new Promise((r) => (release = r));
    base({ "POST /requests": async () => { await gate; return fail(415, "FILE_TYPE_MISMATCH", "The file content does not match its type."); } });
    render(<App />);
    const u = user(); await openNew(u);
    await u.type(screen.getByLabelText("Details"), "Some real details");
    await u.click(screen.getByRole("button", { name: "Submit request" }));
    expect(screen.getByRole("button", { name: "Submitting..." })).toBeDisabled();
    release();
    expect(await screen.findByRole("alert")).toHaveTextContent("The file content does not match its type.");
    expect(screen.getByRole("button", { name: "Submit request" })).toBeEnabled();
  });

  it("opens a request: shows timeline with notes, comments and a real download link; student sees no status buttons", async () => {
    const detail = requestDetail({
      status: "MORE_INFO_NEEDED",
      documents: [{ id: "doc-1", originalName: "receipt.pdf", mimeType: "application/pdf", sizeBytes: 2048, createdAt: "2026-11-18T10:00:00Z" }],
      comments: [{ id: 1, body: "Please upload your ID", createdAt: "2026-11-18T11:00:00Z", author: { id: "s", name: "Ebrima Registry", role: "STAFF" } }],
      history: [
        { id: 1, fromStatus: null, toStatus: "SUBMITTED", note: null, createdAt: "2026-11-18T10:00:00Z", changedBy: { id: "u", name: "Fatou Student", role: "STUDENT" } },
        { id: 2, fromStatus: "IN_PROGRESS", toStatus: "MORE_INFO_NEEDED", note: "ID copy missing", createdAt: "2026-11-18T11:00:00Z", changedBy: { id: "s", name: "Ebrima Registry", role: "STAFF" } },
      ],
      actions: { allowedStatuses: [], canComment: true, canUploadDocument: true, canReopen: false },
    });
    base({ "GET /requests/my": page([listItem({ status: "MORE_INFO_NEEDED" })]), "GET /requests/7": ok(detail) });
    render(<App />);
    await user().click(await screen.findByText(/#7 Transcript request/));
    expect(await screen.findByText(/Reference: SSR-000007/)).toBeInTheDocument();
    expect(screen.getByText(/Note: ID copy missing/)).toBeInTheDocument();
    expect(screen.getByText("Please upload your ID")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "receipt.pdf" });
    expect(link).toHaveAttribute("href", "/api/requests/7/documents/doc-1/download");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(screen.queryByRole("button", { name: /Approve|Reject|Accept|Ask for more info/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Upload document" })).toBeInTheDocument();
  });

  it("closed request: student cannot comment or upload (the server says so through `actions`)", async () => {
    base({ "GET /requests/my": page([listItem({ status: "APPROVED" })]), "GET /requests/7": ok(requestDetail({ status: "APPROVED", actions: { allowedStatuses: [], canComment: false, canUploadDocument: false, canReopen: false } })) });
    render(<App />);
    await user().click(await screen.findByText(/#7 Transcript request/));
    expect(await screen.findByText(/This request is closed, so comments are disabled/)).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Write a comment")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Upload document" })).not.toBeInTheDocument();
  });

  it("adds a comment through the API and reloads the thread", async () => {
    let comments = [];
    const s = base({
      "GET /requests/my": page([listItem()]),
      "GET /requests/7": () => ok(requestDetail({ comments, actions: { allowedStatuses: [], canComment: true, canUploadDocument: false, canReopen: false } })),
      "POST /requests/7/comments": ({ body }) => { comments = [{ id: 1, body: JSON.parse(body).body, createdAt: "2026-11-18T12:00:00Z", author: { id: "u", name: "Fatou Student", role: "STUDENT" } }]; return [201, { data: comments[0] }]; },
    });
    render(<App />);
    const u = user();
    await u.click(await screen.findByText(/#7 Transcript request/));
    await u.type(await screen.findByPlaceholderText("Write a comment"), "  Any news?  ");
    await u.click(screen.getByRole("button", { name: "Add comment" }));
    expect(await screen.findByText("Any news?")).toBeInTheDocument();
    expect(JSON.parse(s.find("POST", "/requests/7/comments")[0].body)).toEqual({ body: "Any news?" });
  });

  it("uploads an extra document to an existing request", async () => {
    const s = base({
      "GET /requests/my": page([listItem()]),
      "GET /requests/7": ok(requestDetail({ actions: { allowedStatuses: [], canComment: true, canUploadDocument: true, canReopen: false } })),
      "POST /requests/7/documents": [201, { data: { id: "d" } }],
    });
    render(<App />);
    const u = user();
    await u.click(await screen.findByText(/#7 Transcript request/));
    await u.upload(await screen.findByLabelText("Add a document"), new File(["%PDF-1.4"], "extra.pdf", { type: "application/pdf" }));
    await u.click(screen.getByRole("button", { name: "Upload document" }));
    expect(await screen.findByText("Document uploaded")).toBeInTheDocument();
    expect(s.find("POST", "/requests/7/documents")[0].body.get("document").name).toBe("extra.pdf");
  });
});

describe("staff: the queue and the request lifecycle", () => {
  const openRequest = async (actions, extra = {}) => {
    const s = mockServer({
      "GET /auth/me": meRoute(staff),
      "GET /staff/requests": page([listItem()]),
      "GET /requests/7": ok(requestDetail({ actions: { allowedStatuses: [], canComment: true, canUploadDocument: false, canReopen: false, ...actions }, ...extra })),
      "PATCH /staff/requests/7/status": ok(requestDetail({ status: "IN_PROGRESS" })),
    });
    render(<App />);
    await user().click(await screen.findByText(/#7 Transcript request/));
    await screen.findByText(/Reference: SSR-000007/);
    return s;
  };

  it("passes search and status filter to the server", async () => {
    const s = mockServer({ "GET /auth/me": meRoute(staff), "GET /staff/requests": page([]) });
    render(<App />);
    const u = user();
    expect(await screen.findByText(/New requests for Registry will appear here/)).toBeInTheDocument();
    await u.type(screen.getByLabelText("Search"), "visa");
    await u.selectOptions(screen.getByLabelText("Status filter"), "IN_PROGRESS");
    await waitFor(() => expect(s.find("GET", "/staff/requests").some((c) => c.query.q === "visa" && c.query.status === "IN_PROGRESS")).toBe(true));
  });

  it("offers ONLY the transitions the server allows (SUBMITTED -> only 'Accept / In progress')", async () => {
    await openRequest({ allowedStatuses: ["IN_PROGRESS"] });
    expect(screen.getByRole("button", { name: "Accept / In progress" })).toBeInTheDocument();
    for (const n of ["Approve", "Reject", "Ask for more info"]) expect(screen.queryByRole("button", { name: n })).not.toBeInTheDocument();
  });

  it("offers all three outcomes from IN_PROGRESS", async () => {
    await openRequest({ allowedStatuses: ["MORE_INFO_NEEDED", "APPROVED", "REJECTED"] }, { status: "IN_PROGRESS" });
    for (const n of ["Approve", "Reject", "Ask for more info"]) expect(screen.getByRole("button", { name: n })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Accept / In progress" })).not.toBeInTheDocument();
  });

  it("requires an explanation for Reject / Ask for more info BEFORE calling the server", async () => {
    const s = await openRequest({ allowedStatuses: ["MORE_INFO_NEEDED", "APPROVED", "REJECTED"] }, { status: "IN_PROGRESS" });
    const u = user();
    await u.click(screen.getByRole("button", { name: "Reject" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Please write an explanation for the student first.");
    await u.click(screen.getByRole("button", { name: "Ask for more info" }));
    expect(s.find("PATCH", "/staff/requests/7/status")).toHaveLength(0);
  });

  it("sends the status change with the note and CSRF token, then shows an honest message", async () => {
    const s = await openRequest({ allowedStatuses: ["IN_PROGRESS"] });
    const u = user();
    await u.type(screen.getByLabelText("Note to the student"), "Working on it");
    await u.click(screen.getByRole("button", { name: "Accept / In progress" }));
    expect(await screen.findByText("Status updated to In Progress")).toBeInTheDocument();
    const call = s.find("PATCH", "/staff/requests/7/status")[0];
    expect(JSON.parse(call.body)).toEqual({ status: "IN_PROGRESS", note: "Working on it" });
    expect(call.headers["X-CSRF-Token"]).toBe("csrf-abc");
    expect(screen.queryByText(/Email sent/)).not.toBeInTheDocument(); // the UI never claims an email was sent
  });

  it("shows the server's refusal (e.g. someone else just changed the request) and reloads the current state", async () => {
    const s = mockServer({
      "GET /auth/me": meRoute(staff), "GET /staff/requests": page([listItem()]),
      "GET /requests/7": ok(requestDetail({ actions: { allowedStatuses: ["IN_PROGRESS"], canComment: true, canUploadDocument: false, canReopen: false } })),
      "PATCH /staff/requests/7/status": fail(409, "INVALID_TRANSITION", "A request that is Approved cannot be moved to In Progress."),
    });
    render(<App />);
    const u = user();
    await u.click(await screen.findByText(/#7 Transcript request/));
    await u.click(await screen.findByRole("button", { name: "Accept / In progress" }));
    expect(await screen.findByText(/cannot be moved to In Progress/)).toBeInTheDocument();
    await waitFor(() => expect(s.find("GET", "/requests/7").length).toBeGreaterThanOrEqual(2));
  });

  it("a closed request shows no status buttons for staff", async () => {
    await openRequest({ allowedStatuses: [] }, { status: "APPROVED" });
    expect(screen.getByText(/Only an administrator can reopen it/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Approve|Reject|Accept/ })).not.toBeInTheDocument();
  });

  it("staff cannot see admin tabs; even if they could click, the server would refuse (tested in backend)", async () => {
    mockServer({ "GET /auth/me": meRoute(staff), "GET /staff/requests": page([]) });
    render(<App />);
    await screen.findByText(/will appear here/);
    for (const t of ["Dashboard", "Users", "Services", "Audit trail", "All requests"]) expect(screen.queryByRole("button", { name: t })).not.toBeInTheDocument();
  });
});

describe("administrator", () => {
  const adminBase = (extra = {}) => mockServer({
    "GET /auth/me": meRoute(admin),
    "GET /admin/dashboard": ok({ totals: { total: 4, outstanding: 2, approved: 1, rejected: 1 }, byStatus: {}, byService: [{ serviceId: 1, name: "Transcript request", count: 3 }], byDepartment: [{ departmentId: 1, name: "Registry", total: 3, outstanding: 1 }], users: { students: 2, staff: 3, admins: 1 } }),
    "GET /admin/departments": ok([{ id: 1, name: "Registry", isActive: true, staffCount: 1, serviceCount: 2 }, { id: 2, name: "Finance", isActive: true, staffCount: 1, serviceCount: 1 }]),
    "GET /admin/services": ok([{ id: 1, name: "Transcript request", description: "d", isActive: true, departmentId: 1, department: { id: 1, name: "Registry" } }]),
    ...extra,
  });

  it("shows all six tabs, and the dashboard shows numbers from the server", async () => {
    adminBase(); render(<App />);
    expect(await screen.findByText("Total requests")).toBeInTheDocument();
    expect(within(screen.getByText("Total requests").closest("div")).getByText("4")).toBeInTheDocument();
    for (const t of ["Dashboard", "All requests", "Users", "Departments", "Services", "Audit trail"]) expect(screen.getByRole("button", { name: t })).toBeInTheDocument();
    expect(screen.getByText(/2 students, 3 staff, 1 administrators/)).toBeInTheDocument();
  });

  it("All requests: filters are sent to the server and a request opens in the read-only monitoring view", async () => {
    const s = adminBase({
      "GET /admin/requests": page([listItem()]),
      "GET /admin/requests/7": ok(requestDetail({ status: "IN_PROGRESS", actions: { allowedStatuses: [], canComment: false, canUploadDocument: false, canReopen: false }, documents: [{ id: "d1", originalName: "private.pdf", mimeType: "application/pdf", sizeBytes: 10, createdAt: "2026-11-18T10:00:00Z" }] })),
    });
    render(<App />);
    const u = user();
    await u.click(await screen.findByRole("button", { name: "All requests" }));
    await u.selectOptions(await screen.findByLabelText("Department filter"), "2");
    await u.selectOptions(screen.getByLabelText("Status filter"), "APPROVED");
    await waitFor(() => expect(s.find("GET", "/admin/requests").some((c) => c.query.departmentId === "2" && c.query.status === "APPROVED")).toBe(true));
    await u.click(await screen.findByText(/#7 Transcript request/));
    expect(await screen.findByText(/Read-only monitoring view/)).toBeInTheDocument();
    expect(s.find("GET", "/admin/requests/7")).toHaveLength(1);
    expect(s.find("GET", "/requests/7")).toHaveLength(0); // admins never use the student/staff endpoint
    expect(screen.queryByRole("button", { name: /Approve|Reject|Accept|Ask for more info|Add comment/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "private.pdf" })).not.toBeInTheDocument(); // no download link for admins
    expect(screen.getByText("private.pdf")).toBeInTheDocument();
    expect(screen.getByText(/Administrators cannot comment/)).toBeInTheDocument();
  });

  it("reopening a closed request needs a reason (checked locally), then calls the API", async () => {
    const s = adminBase({
      "GET /admin/requests": page([listItem({ status: "REJECTED" })]),
      "GET /admin/requests/7": ok(requestDetail({ status: "REJECTED", actions: { allowedStatuses: [], canComment: false, canUploadDocument: false, canReopen: true } })),
      "POST /admin/requests/7/reopen": ok(requestDetail({ status: "IN_PROGRESS" })),
    });
    render(<App />);
    const u = user();
    await u.click(await screen.findByRole("button", { name: "All requests" }));
    await u.click(await screen.findByText(/#7 Transcript request/));
    await u.click(await screen.findByRole("button", { name: "Reopen request" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/at least 10 characters/);
    expect(s.find("POST", "/admin/requests/7/reopen")).toHaveLength(0);
    await u.type(screen.getByLabelText("Reason for reopening"), "Student supplied the missing documents.");
    await u.click(screen.getByRole("button", { name: "Reopen request" }));
    expect(await screen.findByText("Request reopened")).toBeInTheDocument();
    expect(JSON.parse(s.find("POST", "/admin/requests/7/reopen")[0].body)).toEqual({ reason: "Student supplied the missing documents." });
  });

  const usersList = [
    { id: "u-admin", name: "Admin User", email: "a@x.test", role: "ADMIN", departmentId: null, department: null, isActive: true, emailVerified: true },
    { id: "u-s", name: "Fatou Student", email: "f@x.test", role: "STUDENT", departmentId: null, department: null, isActive: true, emailVerified: true },
  ];

  it("Users: promoting to staff requires choosing a department, then calls the role endpoint; you cannot edit yourself", async () => {
    const s = adminBase({ "GET /admin/users": page(usersList), "PATCH /admin/users/u-s/role": ok({ ...usersList[1], role: "STAFF" }) });
    render(<App />);
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Users" }));
    expect(await screen.findByLabelText("Role of Admin User")).toBeDisabled();
    expect(screen.getByText(/\(you\)/)).toBeInTheDocument();
    await u.selectOptions(screen.getByLabelText("Role of Fatou Student"), "STAFF");
    await u.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Choose a department for staff members.")).toBeInTheDocument();
    expect(s.find("PATCH", "/admin/users/u-s/role")).toHaveLength(0);
    await u.selectOptions(screen.getByLabelText("Department of Fatou Student"), "2");
    await u.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Role updated")).toBeInTheDocument();
    expect(JSON.parse(s.find("PATCH", "/admin/users/u-s/role")[0].body)).toEqual({ role: "STAFF", departmentId: 2 });
  });

  it("Users: shows the server's refusal message (e.g. unverified email)", async () => {
    adminBase({ "GET /admin/users": page(usersList), "PATCH /admin/users/u-s/role": fail(409, "EMAIL_NOT_VERIFIED", "This user has not verified their email address yet.") });
    render(<App />);
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Users" }));
    await u.selectOptions(await screen.findByLabelText("Role of Fatou Student"), "ADMIN");
    await u.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/has not verified their email/)).toBeInTheDocument();
  });

  it("Users: disabling an account asks for confirmation first", async () => {
    const s = adminBase({ "GET /admin/users": page(usersList), "PATCH /admin/users/u-s/status": ok({ ...usersList[1], isActive: false }) });
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<App />);
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Users" }));
    await u.click(await screen.findByRole("button", { name: "Disable" }));
    expect(s.find("PATCH", "/admin/users/u-s/status")).toHaveLength(0);
    await u.click(screen.getByRole("button", { name: "Disable" }));
    expect(await screen.findByText("Account disabled")).toBeInTheDocument();
    expect(JSON.parse(s.find("PATCH", "/admin/users/u-s/status")[0].body)).toEqual({ isActive: false });
    confirm.mockRestore();
  });

  it("Departments: create and show the server's 'name taken' error", async () => {
    const s = adminBase({ "POST /admin/departments": fail(409, "NAME_TAKEN", "A department with that name already exists.") });
    render(<App />);
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Departments" }));
    await u.type(await screen.findByLabelText("Name"), "Registry");
    await u.click(screen.getByRole("button", { name: "Add department" }));
    expect(await screen.findByText(/already exists/)).toBeInTheDocument();
    expect(JSON.parse(s.find("POST", "/admin/departments")[0].body)).toEqual({ name: "Registry" });
  });

  it("Services: changing the department (routing) is saved through the API, with an explanation that old requests keep their department", async () => {
    const s = adminBase({ "PATCH /admin/services/1": ok({ id: 1 }) });
    render(<App />);
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Services" }));
    expect(await screen.findByText(/Requests that already exist stay with the department/)).toBeInTheDocument();
    await screen.findByText("Transcript request");
    await u.selectOptions(screen.getAllByDisplayValue("Registry")[0], "2");
    await u.click(screen.getByRole("button", { name: "Save routing" }));
    expect(await screen.findByText("Routing saved")).toBeInTheDocument();
    expect(JSON.parse(s.find("PATCH", "/admin/services/1")[0].body)).toEqual({ departmentId: 2 });
  });

  it("Audit trail: lists entries from the server and filters by action", async () => {
    const s = adminBase({ "GET /admin/audit-logs": page([{ id: 1, action: "REQUEST_REOPENED", entityType: "ServiceRequest", entityId: "7", metadata: { from: "REJECTED", to: "IN_PROGRESS" }, ip: "1.2.3.4", createdAt: "2026-11-18T10:00:00Z", actor: { id: "a", name: "Admin User", role: "ADMIN" } }]) });
    render(<App />);
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Audit trail" }));
    expect(await screen.findByText("from: REJECTED, to: IN_PROGRESS")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("Admin User (admin)")).toBeInTheDocument();
    await u.selectOptions(screen.getByLabelText("Action filter"), "REQUEST_REOPENED");
    await waitFor(() => expect(s.find("GET", "/admin/audit-logs").some((c) => c.query.action === "REQUEST_REOPENED")).toBe(true));
  });
});
