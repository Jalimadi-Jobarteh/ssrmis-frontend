import { useState } from "react";
import { Badge, Card, Button, inputClass, Async } from "../ui";
import { useAsync } from "../hooks/useAsync";
import { requestApi, staffApi } from "../api/requestApi";
import { adminApi } from "../api/adminApi";
import { NOTE_REQUIRED, STATUS_LABELS } from "../constants";
import { formatDate, formatSize } from "../utils/format";
import { fileProblem } from "../utils/validators";

// What the staff buttons look like. Which of them APPEAR is decided by the server (actions.allowedStatuses).
const STATUS_BUTTONS = {
  IN_PROGRESS: { label: "Accept / In progress", color: "navy" },
  MORE_INFO_NEEDED: { label: "Ask for more info", color: "grey" },
  APPROVED: { label: "Approve", color: "green" },
  REJECTED: { label: "Reject", color: "red" },
};

export default function RequestDetail({ me, id, onBack, notify }) {
  const isAdmin = me.role === "ADMIN";
  // Administrators use the read-only monitoring endpoint; students and staff use the normal one.
  const state = useAsync(() => (isAdmin ? adminApi.getRequest(id) : requestApi.get(id)), [id, isAdmin]);

  return (
    <div>
      <Button small color="grey" onClick={onBack}>Back</Button>
      <div className="mt-3">
        <Async state={state} loadingText="Loading request...">
          {(r) => <Body r={r} me={me} reload={state.reload} notify={notify} />}
        </Async>
      </div>
    </div>
  );
}

function Body({ r, me, reload, notify }) {
  const a = r.actions;
  const isStudent = me.role === "STUDENT";
  const closed = r.status === "APPROVED" || r.status === "REJECTED";

  return (
    <div>
      <Card>
        <h2 className="text-xl font-bold flex items-center gap-3 flex-wrap">#{r.id} {r.service.name} <Badge status={r.status} /></h2>
        <p className="mt-2 whitespace-pre-wrap break-words">{r.details}</p>
        <p className="text-sm text-slate-500 mt-2">
          Reference: {r.reference} | Student: {r.student.name} | Department: {r.department.name}
          {r.assignedStaff && <> | Handled by: {r.assignedStaff.name}</>}
        </p>
        <Documents r={r} me={me} reload={reload} notify={notify} />
        {me.role === "STAFF" && a.allowedStatuses.length > 0 && <StatusPanel r={r} reload={reload} notify={notify} />}
        {me.role === "STAFF" && closed && <p className="text-sm text-slate-500 mt-3">This request is closed. Only an administrator can reopen it.</p>}
        {me.role === "ADMIN" && <ReopenPanel r={r} reload={reload} notify={notify} />}
      </Card>

      <Card>
        <h3 className="font-semibold mb-2">Status timeline</h3>
        {r.history.map((h) => (
          <div key={h.id} className="border-l-4 border-slate-200 pl-3 pb-2 text-sm">
            <Badge status={h.toStatus} /> by {h.changedBy.name}<br />
            {h.note && <span className="whitespace-pre-wrap break-words">Note: {h.note}<br /></span>}
            <span className="text-slate-500">{formatDate(h.createdAt)}</span>
          </div>
        ))}
      </Card>

      <Comments r={r} me={me} reload={reload} notify={notify} closedForStudent={isStudent && closed} />
    </div>
  );
}

function Documents({ r, me, reload, notify }) {
  const [file, setFile] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const canDownload = me.role !== "ADMIN"; // the server refuses administrators; we simply don't offer the link

  async function upload() {
    setErr("");
    if (!file) return setErr("Choose a file first.");
    const problem = fileProblem(file);
    if (problem) return setErr(problem);
    setBusy(true);
    try {
      await requestApi.uploadDocument(r.id, file);
      notify("Document uploaded");
      setFile(null);
      reload();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 text-sm">
      <b>Documents:</b>{" "}
      {r.documents.length === 0 ? <span className="text-slate-500">none attached</span> : (
        <ul className="list-disc ml-5">
          {r.documents.map((d) => (
            <li key={d.id}>
              {canDownload
                ? <a className="text-navy underline" href={requestApi.documentUrl(r.id, d.id)} target="_blank" rel="noopener noreferrer">{d.originalName}</a>
                : d.originalName}{" "}
              <span className="text-slate-500">({formatSize(d.sizeBytes)}, {formatDate(d.createdAt)})</span>
            </li>
          ))}
        </ul>
      )}
      {r.actions.canUploadDocument && (
        <div className="mt-2">
          <input className={inputClass} type="file" aria-label="Add a document" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => { setFile(e.target.files[0] || null); setErr(""); }} />
          {err && <p className="text-red-600 text-sm mt-1" role="alert">{err}</p>}
          <Button small disabled={busy} onClick={upload}>{busy ? "Uploading..." : "Upload document"}</Button>
        </div>
      )}
    </div>
  );
}

function StatusPanel({ r, reload, notify }) {
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function change(status) {
    setErr("");
    if (NOTE_REQUIRED.includes(status) && !note.trim()) return setErr("Please write an explanation for the student first.");
    setBusy(true);
    try {
      await staffApi.changeStatus(r.id, { status, note: note.trim() || undefined });
      notify(`Status updated to ${STATUS_LABELS[status]}`);
      setNote("");
      reload();
    } catch (e) {
      notify(e.message, "error");
      if (e.status === 409) reload(); // somebody else changed it: show the current state
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3">
      <h3 className="font-semibold">Update status</h3>
      <textarea className={inputClass + " min-h-16"} aria-label="Note to the student" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note to the student (required when asking for more info or rejecting)" />
      {err && <p className="text-red-600 text-sm mt-1" role="alert">{err}</p>}
      {r.actions.allowedStatuses.map((s) => (
        <Button key={s} small color={STATUS_BUTTONS[s].color} disabled={busy} onClick={() => change(s)}>{STATUS_BUTTONS[s].label}</Button>
      ))}
    </div>
  );
}

function ReopenPanel({ r, reload, notify }) {
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  if (!r.actions.canReopen) {
    return <p className="text-sm text-slate-500 mt-3">Read-only monitoring view. Administrators can inspect requests but not process them.</p>;
  }

  async function reopen() {
    setErr("");
    if (reason.trim().length < 10) return setErr("Explain why this request is being reopened (at least 10 characters).");
    setBusy(true);
    try {
      await adminApi.reopen(r.id, reason.trim());
      notify("Request reopened");
      setReason("");
      reload();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3">
      <h3 className="font-semibold">Reopen this request</h3>
      <p className="text-sm text-slate-500">This request is closed. Reopening is recorded in the history and audit trail, and the student is notified.</p>
      <textarea className={inputClass + " min-h-16"} aria-label="Reason for reopening" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for reopening (required)" />
      {err && <p className="text-red-600 text-sm mt-1" role="alert">{err}</p>}
      <Button small color="red" disabled={busy} onClick={reopen}>Reopen request</Button>
    </div>
  );
}

function Comments({ r, me, reload, notify, closedForStudent }) {
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  async function add() {
    if (!comment.trim()) return;
    setBusy(true);
    try {
      await requestApi.addComment(r.id, comment.trim());
      setComment("");
      reload();
    } catch (e) {
      notify(e.message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h3 className="font-semibold mb-2">Comments</h3>
      {r.comments.length === 0 && <p className="text-sm text-slate-500">No comments yet.</p>}
      {r.comments.map((c) => (
        <div key={c.id} className="border-l-4 border-slate-200 pl-3 pb-2 text-sm">
          <b>{c.author.name}</b>: <span className="whitespace-pre-wrap break-words">{c.body}</span><br />
          <span className="text-slate-500">{formatDate(c.createdAt)}</span>
        </div>
      ))}
      {r.actions.canComment ? (
        <>
          <textarea className={inputClass + " min-h-20"} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Write a comment" maxLength={1000} />
          <Button small disabled={busy} onClick={add}>{busy ? "Sending..." : "Add comment"}</Button>
        </>
      ) : (
        <p className="text-sm text-slate-500 mt-2">
          {closedForStudent ? "This request is closed, so comments are disabled." : me.role === "ADMIN" ? "Administrators cannot comment on requests." : ""}
        </p>
      )}
    </Card>
  );
}
