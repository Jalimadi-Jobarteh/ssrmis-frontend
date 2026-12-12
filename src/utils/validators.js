// Quick checks for forms so people get instant feedback. The SERVER repeats every check:
// nothing here is a security measure, it is only convenience.
import { MAX_UPLOAD_BYTES, ALLOWED_UPLOAD_TYPES } from "../constants";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COMMON = ["password123", "1234567890", "qwertyuiop", "password1234", "iloveyou123", "welcome1234", "admin12345", "letmein1234"];

export function passwordProblem(password) {
  if (password.length < 10) return "Password must be at least 10 characters.";
  if (password.length > 128) return "Password must be at most 128 characters.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Password must contain at least one letter and one number.";
  if (COMMON.includes(password.toLowerCase())) return "That password is too common. Choose a different one.";
  return "";
}

export const emailDomainProblem = (email, allowedDomains = []) => {
  if (!allowedDomains.length) return "";
  const domain = email.split("@")[1]?.toLowerCase();
  const ok = allowedDomains.map((d) => d.toLowerCase().replace(/^@/, "")).includes(domain);
  return ok ? "" : `Registration is limited to these email domains: ${allowedDomains.join(", ")}.`;
};

// Returns an error message, or "" when everything is fine.
export function registrationProblem({ name, email, password, confirm }, allowedDomains = []) {
  const cleanEmail = email.trim().toLowerCase();
  if (name.trim().length < 2) return "Enter your full name.";
  if (!EMAIL.test(cleanEmail)) return "Enter a valid email address.";
  const domain = emailDomainProblem(cleanEmail, allowedDomains);
  if (domain) return domain;
  const pw = passwordProblem(password);
  if (pw) return pw;
  const local = cleanEmail.split("@")[0];
  if (local.length >= 4 && password.toLowerCase().includes(local)) return "Password must not contain your email name.";
  if (password !== confirm) return "Passwords do not match.";
  return "";
}

export function fileProblem(file) {
  if (!file) return "";
  if (!ALLOWED_UPLOAD_TYPES.includes(file.type)) return "Only PDF, JPG or PNG files are allowed.";
  if (file.size > MAX_UPLOAD_BYTES) return "File is bigger than 2 MB.";
  if (file.size === 0) return "That file is empty.";
  return "";
}
