// REAL React app  ->  REAL fetch  ->  REAL Express backend  ->  REAL PostgreSQL.
// Nothing about the server is mocked. After each user action we read the database directly.
import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../src/App.jsx";
import { setCsrfToken } from "../../src/api/client";
import {
  installBrowserLikeFetch,
  resetCookies,
  cookieNames,
  sql,
  one,
  emailsTo,
  verificationToken,
  PASSWORD,
} from "./support.js";
import { STORAGE_DIR } from "./paths.js";

const PDF = () =>
  new File(
    [
      "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n",
    ],
    "proof-of-payment.pdf",
    { type: "application/pdf" },
  );
const NAMES = {
  "newstudent@e2e.test": "Aminata Jallow",
  "finance@e2e.test": "Isatou Finance",
  "registry@e2e.test": "Ebrima Registry",
  "admin@e2e.test": "Admin User",
  "student2@e2e.test": "Other Student",
};
const u = () => userEvent.setup();

beforeAll(() => {
  installBrowserLikeFetch();
});

// Shows the login screen or whoever is logged in; makes sure `email` ends up logged in through the UI.
async function signInAs(email) {
  const ui = u();
  if (document.body.children.length === 0) render(<App />); // mount once per test; later calls switch user inside the same page
  await waitFor(() =>
    expect(screen.queryByText(/Checking your session/)).not.toBeInTheDocument(),
  );
  if (!screen.queryByRole("heading", { name: "Log in" })) {
    if (screen.queryByText(new RegExp(NAMES[email]))) return ui; // session restored from the cookie
    await ui.click(screen.getByRole("button", { name: "Log out" }));
    await screen.findByRole("heading", { name: "Log in" });
  }
  await ui.type(screen.getByLabelText("Email"), email);
  await ui.type(screen.getByLabelText("Password"), PASSWORD);
  await ui.click(screen.getByRole("button", { name: "Log in" }));
  await screen.findByText(new RegExp(NAMES[email]));
  return ui;
}
const signOut = async (ui) => {
  await ui.click(screen.getByRole("button", { name: "Log out" }));
  await screen.findByRole("heading", { name: "Log in" });
};
const openRequestCard = async (ui, text) => {
  await ui.click(await screen.findByText(text));
  return screen.findByText(/Reference: SSR-/);
};

describe("full journey through the real stack", () => {
  it("1. a student registers in the UI; the account is stored hashed and unverified; login is refused until the emailed link is used", async () => {
    const ui = u();
    render(<App />);
    await ui.click(
      await screen.findByRole("button", { name: "Create a student account" }),
    );
    await ui.type(screen.getByLabelText("Full name"), "Aminata Jallow");
    await ui.type(screen.getByLabelText("Email"), "newstudent@e2e.test");
    await ui.type(screen.getByLabelText("Password"), PASSWORD);
    await ui.type(screen.getByLabelText("Confirm password"), PASSWORD);
    await ui.click(screen.getByRole("button", { name: "Create account" }));
    expect(
      await screen.findByRole("heading", { name: "Account created" }),
    ).toBeInTheDocument();

    const row = one(
      `SELECT role, "passwordHash", "emailVerifiedAt", "departmentId" FROM "User" WHERE email='newstudent@e2e.test'`,
    );
    expect(row.role).toBe("STUDENT");
    expect(row.passwordHash).toMatch(/^\$argon2id\$/);
    expect(row.passwordHash).not.toContain(PASSWORD);
    expect(row.emailVerifiedAt).toBeNull();
    await waitFor(() => expect(emailsTo("newstudent@e2e.test").length).toBe(1)); // the server "sent" the verification email

    await ui.click(screen.getByRole("button", { name: "Go to log in" }));
    await ui.clear(screen.getByLabelText("Email"));
    await ui.type(screen.getByLabelText("Email"), "newstudent@e2e.test");
    await ui.type(screen.getByLabelText("Password"), PASSWORD);
    await ui.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /confirm your email/i,
    );
    expect(
      screen.getByRole("button", { name: "Resend verification email" }),
    ).toBeInTheDocument();
    expect(cookieNames()).toEqual([]); // no session was created
  });

  it("2. the emailed verification link activates the account (token is single-use)", async () => {
    const token = verificationToken("newstudent@e2e.test");
    window.history.replaceState(
      {},
      "",
      `/verify-email?token=${encodeURIComponent(token)}`,
    );
    const ui = u();
    render(<App />);
    expect(
      await screen.findByRole("heading", { name: "Email verified" }),
    ).toBeInTheDocument();
    expect(
      one(
        `SELECT "emailVerifiedAt" FROM "User" WHERE email='newstudent@e2e.test'`,
      ).emailVerifiedAt,
    ).not.toBeNull();
    await ui.click(screen.getByRole("button", { name: "Go to log in" }));
    expect(
      await screen.findByRole("heading", { name: "Log in" }),
    ).toBeInTheDocument();

    // the same link again is refused
    cleanupAndReopen(token);
    expect(
      await screen.findByRole("heading", {
        name: "Could not verify your email",
      }),
    ).toBeInTheDocument();
  });

  it("3. the student logs in, submits a request with a PDF; request, history, document row, audit entry and the private file all exist", async () => {
    window.history.replaceState({}, "", "/");
    const ui = await signInAs("newstudent@e2e.test");
    expect(cookieNames()).toEqual(["ssrmis_sid"]);
    await ui.click(screen.getByRole("button", { name: "New request" }));
    await ui.selectOptions(
      await screen.findByLabelText("Service"),
      screen.getByRole("option", { name: "Fee clearance" }),
    );
    await ui.type(
      screen.getByLabelText("Details"),
      "Please clear my fees, proof of payment attached.",
    );
    await ui.upload(screen.getByLabelText(/Supporting document/), PDF());
    await ui.click(screen.getByRole("button", { name: "Submit request" }));
    expect(
      await screen.findByText("Request submitted and sent to Finance"),
    ).toBeInTheDocument();
    expect(await screen.findByText(/Please clear my fees/)).toBeInTheDocument(); // back on "My requests", loaded from the server

    const r = one(
      `SELECT r.id, r.status, d.name AS dept, s.name AS service, u.email FROM "ServiceRequest" r JOIN "Department" d ON d.id=r."departmentId" JOIN "Service" s ON s.id=r."serviceId" JOIN "User" u ON u.id=r."studentId"`,
    );
    expect(r).toMatchObject({
      status: "SUBMITTED",
      dept: "Finance",
      service: "Fee clearance",
      email: "newstudent@e2e.test",
    });
    expect(
      one(
        `SELECT count(*)::int AS n FROM "RequestHistory" WHERE "requestId"=${r.id} AND "fromStatus" IS NULL AND "toStatus"='SUBMITTED'`,
      ).n,
    ).toBe(1);
    expect(
      one(
        `SELECT count(*)::int AS n FROM "AuditLog" WHERE action='REQUEST_SUBMITTED' AND "entityId"='${r.id}'`,
      ).n,
    ).toBe(1);

    const doc = one(
      `SELECT "originalName", "storageKey", "mimeType", "sizeBytes" FROM "Document" WHERE "requestId"=${r.id}`,
    );
    expect(doc).toMatchObject({
      originalName: "proof-of-payment.pdf",
      mimeType: "application/pdf",
    });
    const onDisk = path.join(STORAGE_DIR, doc.storageKey);
    expect(fs.existsSync(onDisk)).toBe(true);
    expect(fs.statSync(onDisk).size).toBe(doc.sizeBytes);
    if (process.platform !== "win32") {
      expect(fs.statSync(onDisk).mode & 0o777).toBe(0o600);
    }
    await waitFor(() =>
      expect(
        emailsTo("newstudent@e2e.test").some(
          (m) => m.includes("Fee clearance") && m.includes("SSR-"),
        ),
      ).toBe(true),
    );
  });

  it("4. a page refresh restores the session from the cookie; the student can download exactly the file they uploaded", async () => {
    const ui = u();
    render(<App />); // a brand-new page load: only the cookie survives
    expect(
      await screen.findByText(/Aminata Jallow \(student\)/),
    ).toBeInTheDocument();
    await openRequestCard(ui, /#1 Fee clearance/);
    const link = await screen.findByRole("link", {
      name: "proof-of-payment.pdf",
    });
    const res = await fetch(
      link.getAttribute("href").replace(/^\/api/, `http://localhost:5099/api`),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toMatch(/^attachment/);
    const bytes = Buffer.from(await res.arrayBuffer());
    const doc = one(`SELECT "storageKey" FROM "Document"`);
    expect(
      bytes.equals(fs.readFileSync(path.join(STORAGE_DIR, doc.storageKey))),
    ).toBe(true);
    expect(
      one(
        `SELECT count(*)::int AS n FROM "AuditLog" WHERE action='DOCUMENT_DOWNLOADED'`,
      ).n,
    ).toBe(1);
  });

  it("5. only the right department sees the request: Registry staff do not, Finance staff do", async () => {
    let ui = await signInAs("newstudent@e2e.test");
    await signOut(ui);
    expect(cookieNames()).toEqual([]); // logout cleared the cookie
    expect(one(`SELECT count(*)::int AS n FROM "Session"`).n).toBe(0); // and destroyed the session in the database

    ui = await signInAs("registry@e2e.test");
    expect(
      await screen.findByText(/New requests for Registry will appear here/),
    ).toBeInTheDocument();
    await signOut(ui);

    ui = await signInAs("finance@e2e.test");
    expect(await screen.findByText(/#1 Fee clearance/)).toBeInTheDocument();
    expect(
      screen.getByText(/Isatou Finance \(staff, Finance\)/),
    ).toBeInTheDocument();
  });

  it("6. staff walk the request through the lifecycle in the UI; every step is saved with history and audit; illegal or note-less steps are blocked", async () => {
    const ui = await signInAs("finance@e2e.test");
    await openRequestCard(ui, /#1 Fee clearance/);
    // SUBMITTED: only "Accept" is offered
    expect(
      screen.getByRole("button", { name: "Accept / In progress" }),
    ).toBeInTheDocument();
    for (const n of ["Approve", "Reject", "Ask for more info"])
      expect(screen.queryByRole("button", { name: n })).not.toBeInTheDocument();

    await ui.click(
      screen.getByRole("button", { name: "Accept / In progress" }),
    );
    expect(
      await screen.findByText("Status updated to In Progress"),
    ).toBeInTheDocument();
    expect(
      one(
        `SELECT status, "assignedStaffId" IS NOT NULL AS assigned FROM "ServiceRequest" WHERE id=1`,
      ),
    ).toEqual({ status: "IN_PROGRESS", assigned: true });

    // IN_PROGRESS: the three outcomes appear; rejecting without a note is blocked in the UI and nothing changes
    await ui.click(await screen.findByRole("button", { name: "Reject" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Please write an explanation",
    );
    expect(one(`SELECT status FROM "ServiceRequest" WHERE id=1`).status).toBe(
      "IN_PROGRESS",
    );

    await ui.type(
      screen.getByLabelText("Note to the student"),
      "Please also upload a copy of your student ID.",
    );
    await ui.click(screen.getByRole("button", { name: "Ask for more info" }));
    expect(
      await screen.findByText("Status updated to More Info Needed"),
    ).toBeInTheDocument();
    expect(one(`SELECT status FROM "ServiceRequest" WHERE id=1`).status).toBe(
      "MORE_INFO_NEEDED",
    );
    // from MORE_INFO_NEEDED the only way forward is back to In progress
    expect(
      await screen.findByRole("button", { name: "Accept / In progress" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Approve" }),
    ).not.toBeInTheDocument();

    const hist = sql(
      `SELECT "fromStatus", "toStatus", note FROM "RequestHistory" WHERE "requestId"=1 ORDER BY id`,
    );
    expect(hist.map((h) => h.toStatus)).toEqual([
      "SUBMITTED",
      "IN_PROGRESS",
      "MORE_INFO_NEEDED",
    ]);
    expect(hist[2]).toEqual({
      fromStatus: "IN_PROGRESS",
      toStatus: "MORE_INFO_NEEDED",
      note: "Please also upload a copy of your student ID.",
    });
    expect(
      one(
        `SELECT count(*)::int AS n FROM "AuditLog" WHERE action='REQUEST_STATUS_CHANGED'`,
      ).n,
    ).toBe(2);
    await waitFor(() =>
      expect(
        emailsTo("newstudent@e2e.test").some(
          (m) => m.includes("More Info Needed") && m.includes("student ID"),
        ),
      ).toBe(true),
    );
  });

  it("7. the student sees the staff note, replies with a comment and an extra document; both persist", async () => {
    const ui = await signInAs("newstudent@e2e.test");
    await openRequestCard(ui, /#1 Fee clearance/);
    expect(
      await screen.findByText(
        /Note: Please also upload a copy of your student ID/,
      ),
    ).toBeInTheDocument();
    await ui.type(
      screen.getByPlaceholderText("Write a comment"),
      "Here is my student ID.",
    );
    await ui.click(screen.getByRole("button", { name: "Add comment" }));
    expect(
      await screen.findByText("Here is my student ID."),
    ).toBeInTheDocument();
    await ui.upload(
      screen.getByLabelText("Add a document"),
      new File(["%PDF-1.4\n%%EOF\n"], "student-id.pdf", {
        type: "application/pdf",
      }),
    );
    await ui.click(screen.getByRole("button", { name: "Upload document" }));
    expect(await screen.findByText("Document uploaded")).toBeInTheDocument();
    expect(
      await screen.findByRole("link", { name: "student-id.pdf" }),
    ).toBeInTheDocument();
    expect(one(`SELECT body FROM "Comment" WHERE "requestId"=1`).body).toBe(
      "Here is my student ID.",
    );
    expect(
      one(`SELECT count(*)::int AS n FROM "Document" WHERE "requestId"=1`).n,
    ).toBe(2);
  });

  it("8. the server rejects a fake PDF; the UI shows the server's message and nothing is stored", async () => {
    const ui = await signInAs("newstudent@e2e.test");
    await ui.click(screen.getByRole("button", { name: "New request" }));
    await ui.type(
      await screen.findByLabelText("Details"),
      "Request with a disguised file.",
    );
    // looks like a PDF to the browser (type + name), but its content is plain text
    await ui.upload(
      screen.getByLabelText(/Supporting document/),
      new File(["just some text, not a pdf"], "fake.pdf", {
        type: "application/pdf",
      }),
    );
    await ui.click(screen.getByRole("button", { name: "Submit request" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Only PDF, JPG or PNG files are allowed/,
    );
    expect(one(`SELECT count(*)::int AS n FROM "ServiceRequest"`).n).toBe(1); // no second request was created
  });

  it("9. staff resume work and approve; the request is final; the student can no longer comment", async () => {
    let ui = await signInAs("newstudent@e2e.test");
    await signOut(ui);
    ui = await signInAs("finance@e2e.test");
    await openRequestCard(ui, /#1 Fee clearance/);
    expect(
      await screen.findByText("Here is my student ID."),
    ).toBeInTheDocument();
    await ui.click(
      screen.getByRole("button", { name: "Accept / In progress" }),
    );
    await screen.findByText("Status updated to In Progress");
    await ui.type(
      screen.getByLabelText("Note to the student"),
      "Fees cleared.",
    );
    await ui.click(await screen.findByRole("button", { name: "Approve" }));
    expect(
      await screen.findByText("Status updated to Approved"),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/Only an administrator can reopen it/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Approve|Reject|Accept/ }),
    ).not.toBeInTheDocument();
    expect(one(`SELECT status FROM "ServiceRequest" WHERE id=1`).status).toBe(
      "APPROVED",
    );

    await signOut(ui);
    ui = await signInAs("newstudent@e2e.test");
    await openRequestCard(ui, /#1 Fee clearance/);
    expect(
      await screen.findByText(
        /This request is closed, so comments are disabled/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Add comment" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Upload document" }),
    ).not.toBeInTheDocument();
  });

  it("10. the administrator monitors everything read-only, then reopens the request with a reason", async () => {
    let ui = await signInAs("newstudent@e2e.test");
    await signOut(ui);
    ui = await signInAs("admin@e2e.test");
    // dashboard numbers come from the database
    expect(await screen.findByText("Total requests")).toBeInTheDocument();
    const total = screen.getByText("Total requests").closest("div");
    expect(within(total).getByText("1")).toBeInTheDocument();
    expect(
      screen.getByText(/3 students, 3 staff, 1 administrators/),
    ).toBeInTheDocument();

    await ui.click(screen.getByRole("button", { name: "All requests" }));
    await ui.type(await screen.findByLabelText("Search"), "Aminata");
    await openRequestCard(ui, /#1 Fee clearance/);
    expect(
      await screen.findByText(/Read-only monitoring view|Reopen this request/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: /Approve|Reject|Accept|Add comment/,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "proof-of-payment.pdf" }),
    ).not.toBeInTheDocument(); // admins get no download link
    expect(
      one(
        `SELECT count(*)::int AS n FROM "AuditLog" WHERE action='REQUEST_VIEWED_BY_ADMIN'`,
      ).n,
    ).toBeGreaterThanOrEqual(1);

    await ui.click(screen.getByRole("button", { name: "Reopen request" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      /at least 10 characters/,
    );
    expect(one(`SELECT status FROM "ServiceRequest" WHERE id=1`).status).toBe(
      "APPROVED",
    );
    await ui.type(
      screen.getByLabelText("Reason for reopening"),
      "Finance found one more payment to review.",
    );
    await ui.click(screen.getByRole("button", { name: "Reopen request" }));
    expect(await screen.findByText("Request reopened")).toBeInTheDocument();
    expect(one(`SELECT status FROM "ServiceRequest" WHERE id=1`).status).toBe(
      "IN_PROGRESS",
    );
    expect(
      one(
        `SELECT note FROM "RequestHistory" WHERE "requestId"=1 ORDER BY id DESC LIMIT 1`,
      ).note,
    ).toContain("Finance found one more payment");
    expect(
      one(
        `SELECT metadata->>'reason' AS reason FROM "AuditLog" WHERE action='REQUEST_REOPENED'`,
      ).reason,
    ).toBe("Finance found one more payment to review.");
  });

  it("11. administrator: change routing, create a department, promote a user; the database changes and new requests follow the new routing", async () => {
    const ui = await signInAs("admin@e2e.test");
    await ui.click(screen.getByRole("button", { name: "Departments" }));
    await ui.type(await screen.findByLabelText("Name"), "Library");
    await ui.click(screen.getByRole("button", { name: "Add department" }));
    expect(await screen.findByText("Department created")).toBeInTheDocument();
    expect(
      one(`SELECT count(*)::int AS n FROM "Department" WHERE name='Library'`).n,
    ).toBe(1);

    await ui.click(screen.getByRole("button", { name: "Services" }));
    const feeCard = (await screen.findByText("Fee clearance")).closest(
      "div.bg-white",
    );
    await ui.selectOptions(
      within(feeCard).getByRole("combobox"),
      within(feeCard).getByRole("option", { name: "Registry" }),
    );
    await ui.click(
      within(feeCard).getByRole("button", { name: "Save routing" }),
    );
    expect(await screen.findByText("Routing saved")).toBeInTheDocument();
    expect(
      one(
        `SELECT d.name FROM "Service" s JOIN "Department" d ON d.id=s."departmentId" WHERE s.name='Fee clearance'`,
      ).name,
    ).toBe("Registry");
    expect(
      one(
        `SELECT count(*)::int AS n FROM "AuditLog" WHERE action='SERVICE_ROUTING_CHANGED'`,
      ).n,
    ).toBe(1);

    await ui.click(screen.getByRole("button", { name: "Users" }));
    await ui.selectOptions(
      await screen.findByLabelText("Role of Other Student"),
      "STAFF",
    );
    const deptSelect = screen.getByLabelText("Department of Other Student");
    await ui.selectOptions(
      deptSelect,
      within(deptSelect).getByRole("option", { name: "Library" }),
    );
    await ui.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Role updated")).toBeInTheDocument();
    expect(
      one(
        `SELECT u.role, d.name AS dept FROM "User" u JOIN "Department" d ON d.id=u."departmentId" WHERE u.email='student2@e2e.test'`,
      ),
    ).toEqual({ role: "STAFF", dept: "Library" });

    await ui.click(screen.getByRole("button", { name: "Audit trail" }));
    const table = await screen.findByRole("table");
    expect(
      await within(table).findByText(/user role changed/),
    ).toBeInTheDocument();
    expect(
      within(table).getAllByText(/service routing changed/).length,
    ).toBeGreaterThan(0);

    // a NEW fee-clearance request now goes to Registry; the old one stayed with Finance
    await signOut(ui);
    const s = await signInAs("newstudent@e2e.test");
    await s.click(screen.getByRole("button", { name: "New request" }));
    await s.selectOptions(
      await screen.findByLabelText("Service"),
      screen.getByRole("option", { name: "Fee clearance" }),
    );
    await s.type(
      screen.getByLabelText("Details"),
      "Second fee clearance request.",
    );
    await s.click(screen.getByRole("button", { name: "Submit request" }));
    expect(
      await screen.findByText("Request submitted and sent to Registry"),
    ).toBeInTheDocument();
    expect(
      sql(
        `SELECT r.id, d.name AS dept FROM "ServiceRequest" r JOIN "Department" d ON d.id=r."departmentId" ORDER BY r.id`,
      ),
    ).toEqual([
      { id: 1, dept: "Finance" },
      { id: 2, dept: "Registry" },
    ]);
  });

  it("12. when the session disappears on the server, the next action sends the user to the login screen with an explanation", async () => {
    const ui = await signInAs("newstudent@e2e.test");
    sql(`DELETE FROM "Session"`); // e.g. expired, or an administrator disabled the account
    await ui.click(screen.getByRole("button", { name: "New request" })); // loads /services -> 401
    expect(
      await screen.findByRole("heading", { name: "Log in" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Your session has expired/)).toBeInTheDocument();
    expect(cookieNames().length).toBe(0); // the server told the browser to drop the dead cookie
  });

  it("13. after the whole journey the browser has stored no application data (localStorage and sessionStorage are empty)", async () => {
    const ui = await signInAs("newstudent@e2e.test");
    expect(
      screen.queryByRole("button", { name: "Request queue" }),
    ).not.toBeInTheDocument();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    await signOut(ui);
    setCsrfToken(null);
    expect(localStorage.length).toBe(0);
  });
});

// helper used by test 2: open the verify page again with the same token, in a fresh render
import { cleanup } from "@testing-library/react";
function cleanupAndReopen(token) {
  cleanup();
  window.history.replaceState(
    {},
    "",
    `/verify-email?token=${encodeURIComponent(token)}`,
  );
  render(<App />);
}
