import { useState } from "react";
import { Badge, Card, Button, Field, inputClass, Async, Pager } from "../ui";
import { useAsync } from "../hooks/useAsync";
import { requestApi } from "../api/requestApi";
import { catalogApi } from "../api/catalogApi";
import { fileProblem } from "../utils/validators";

// One row in a list of requests. Students, staff AND administrators all use this.
export function RequestCard({ r, onOpen }) {
  return (
    <Card className="cursor-pointer hover:border-navy flex justify-between items-center gap-3" onClick={() => onOpen(r.id)}>
      <div>
        <b>#{r.id} {r.service.name}</b><br />
        <span className="text-sm text-slate-500">{r.details.slice(0, 70)} | {r.department.name}</span>
      </div>
      <Badge status={r.status} />
    </Card>
  );
}

export function MyRequests({ onOpen }) {
  const [page, setPage] = useState(1);
  const state = useAsync(() => requestApi.mine({ page }), [page]); // real records from the server
  return (
    <Async state={state} loadingText="Loading your requests...">
      {({ data, pagination }) =>
        data.length === 0 ? (
          <Card>You have no requests yet. Open "New request" to start one.</Card>
        ) : (
          <>
            {data.map((r) => <RequestCard key={r.id} r={r} onOpen={onOpen} />)}
            <Pager pagination={pagination} onPage={setPage} />
          </>
        )
      }
    </Async>
  );
}

export function NewRequest({ notify, onDone }) {
  const services = useAsync(() => catalogApi.services(), []);
  const [serviceId, setServiceId] = useState("");
  const [details, setDetails] = useState("");
  const [file, setFile] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(list) {
    setErr("");
    if (!details.trim()) return setErr("Please describe your request.");
    if (details.trim().length < 5) return setErr("Please add a little more detail (at least 5 characters).");
    const problem = fileProblem(file); // instant feedback; the server checks the real file content again
    if (problem) return setErr(problem);
    setBusy(true);
    try {
      // The server decides the department and returns the saved request.
      const saved = await requestApi.create({ serviceId: Number(serviceId || list[0].id), details: details.trim(), file });
      notify("Request submitted and sent to " + saved.department.name);
      onDone();
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  }

  return (
    <Async state={services} loadingText="Loading services...">
      {(list) => (
        <Card>
          <h2 className="text-xl font-bold">Submit a request</h2>
          <Field label="Service">
            <select className={inputClass} value={serviceId || list[0]?.id} onChange={(e) => setServiceId(e.target.value)}>
              {list.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="Details">
            <textarea className={inputClass + " min-h-24"} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Explain what you need" maxLength={2000} />
          </Field>
          <Field label="Supporting document (PDF, JPG or PNG, max 2 MB)">
            <input className={inputClass} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files[0] || null)} />
          </Field>
          <p className="text-sm text-slate-500 mt-2">For transcripts and fee clearance, attach your proof of payment. Finance staff will check it manually.</p>
          {err && <p className="text-red-600 text-sm mt-2" role="alert">{err}</p>}
          <Button disabled={busy || list.length === 0} onClick={() => submit(list)}>
            {busy ? (file ? "Uploading and submitting..." : "Submitting...") : "Submit request"}
          </Button>
        </Card>
      )}
    </Async>
  );
}
