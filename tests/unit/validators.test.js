import { describe, it, expect } from "vitest";
import { passwordProblem, registrationProblem, fileProblem, emailDomainProblem } from "../../src/utils/validators";
import { formatSize, describeMetadata } from "../../src/utils/format";

const good = { name: "Aminata Jallow", email: "aminata@example.com", password: "Valid-pass-123", confirm: "Valid-pass-123" };

describe("registration checks (same rules as the server)", () => {
  it("accepts a good registration", () => expect(registrationProblem(good)).toBe(""));
  it.each([
    ["short name", { name: "A" }, /full name/],
    ["bad email", { email: "nope" }, /valid email/],
    ["short password", { password: "Ab1", confirm: "Ab1" }, /at least 10/],
    ["no digit", { password: "abcdefghijkl", confirm: "abcdefghijkl" }, /letter and one number/],
    ["common password", { password: "password123", confirm: "password123" }, /too common/],
    ["mismatch", { confirm: "Different-pass-1" }, /do not match/],
    ["password containing email name", { password: "Aminata-2026-x", confirm: "Aminata-2026-x" }, /email name/],
  ])("rejects %s", (_n, over, pattern) => expect(registrationProblem({ ...good, ...over })).toMatch(pattern));

  it("applies the configured email domain list, and not when the list is empty", () => {
    expect(registrationProblem(good, [])).toBe("");
    expect(registrationProblem(good, ["utg.edu.gm"])).toMatch(/limited to these email domains/);
    expect(registrationProblem({ ...good, email: "a.b@UTG.edu.gm" }, ["utg.edu.gm"])).toBe("");
    expect(emailDomainProblem("x@utg.edu.gm.evil.com", ["utg.edu.gm"])).not.toBe("");
  });
  it("passwordProblem boundaries", () => {
    expect(passwordProblem("a1" + "x".repeat(8))).toBe("");
    expect(passwordProblem("a1" + "x".repeat(7))).not.toBe("");
    expect(passwordProblem("a1" + "x".repeat(127))).not.toBe("");
  });
});

describe("file checks", () => {
  const f = (type, size = 100) => ({ type, size });
  it("accepts pdf/jpg/png under 2 MB", () => { for (const t of ["application/pdf", "image/jpeg", "image/png"]) expect(fileProblem(f(t))).toBe(""); });
  it("rejects other types, empty and oversized files; no file is fine", () => {
    expect(fileProblem(f("text/plain"))).toMatch(/Only PDF/);
    expect(fileProblem(f("application/pdf", 2 * 1024 * 1024 + 1))).toMatch(/2 MB/);
    expect(fileProblem(f("application/pdf", 2 * 1024 * 1024))).toBe("");
    expect(fileProblem(f("application/pdf", 0))).toMatch(/empty/);
    expect(fileProblem(null)).toBe("");
  });
});

describe("formatting", () => {
  it("formats sizes and audit details", () => {
    expect(formatSize(500)).toBe("500 B");
    expect(formatSize(2048)).toBe("2 KB");
    expect(formatSize(1.5 * 1024 * 1024)).toBe("1.5 MB");
    expect(describeMetadata({ from: "SUBMITTED", to: "IN_PROGRESS", note: null })).toBe("from: SUBMITTED, to: IN_PROGRESS");
    expect(describeMetadata(null)).toBe("");
  });
});
