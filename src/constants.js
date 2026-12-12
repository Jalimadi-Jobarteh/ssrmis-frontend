// Lists that never change while the app runs.
// The STATUS values are the exact words the backend uses (database enum). Labels are what people read.
export const STATUSES = ["SUBMITTED", "IN_PROGRESS", "MORE_INFO_NEEDED", "APPROVED", "REJECTED"];
export const FINAL_STATUSES = ["APPROVED", "REJECTED"];

export const STATUS_LABELS = {
  SUBMITTED: "Submitted",
  IN_PROGRESS: "In Progress",
  MORE_INFO_NEEDED: "More Info Needed",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

// Tailwind background colour for each status badge (unchanged from the original design)
export const STATUS_COLORS = {
  SUBMITTED: "bg-slate-500",
  IN_PROGRESS: "bg-amber-600",
  MORE_INFO_NEEDED: "bg-purple-600",
  APPROVED: "bg-green-700",
  REJECTED: "bg-red-600",
};

// The server enforces these too. They exist here only to give instant feedback before uploading.
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const ALLOWED_UPLOAD_TYPES = ["application/pdf", "image/jpeg", "image/png"];

// Statuses that need an explanation for the student (same rule as the backend).
export const NOTE_REQUIRED = ["MORE_INFO_NEEDED", "REJECTED"];

export const ROLE_LABELS = { STUDENT: "student", STAFF: "staff", ADMIN: "admin" };

export const AUDIT_ACTIONS = [
  "AUTH_LOGIN_SUCCESS", "AUTH_LOGIN_FAILED", "AUTH_LOGOUT", "USER_REGISTERED", "EMAIL_VERIFIED",
  "USER_ROLE_CHANGED", "USER_DEPARTMENT_CHANGED", "USER_STATUS_CHANGED",
  "DEPARTMENT_CREATED", "DEPARTMENT_UPDATED", "SERVICE_CREATED", "SERVICE_UPDATED", "SERVICE_ROUTING_CHANGED",
  "REQUEST_SUBMITTED", "REQUEST_STATUS_CHANGED", "REQUEST_REOPENED", "REQUEST_VIEWED_BY_ADMIN",
  "DOCUMENT_UPLOADED", "DOCUMENT_DOWNLOADED", "NOTIFICATION_FAILED",
];
