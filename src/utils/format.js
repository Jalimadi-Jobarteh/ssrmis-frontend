// The server stores exact timestamps; this turns them into the same style the original app showed.
export const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "";

export function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const prettyAction = (a) => a.toLowerCase().replace(/_/g, " ");

// A compact one-line summary of an audit entry's details.
export function describeMetadata(meta) {
  if (!meta || typeof meta !== "object") return "";
  return Object.entries(meta)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`)
    .join(", ");
}
