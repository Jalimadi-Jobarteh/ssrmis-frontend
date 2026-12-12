import { useState } from "react";
import { Card, inputClass, Async, Pager } from "../ui";
import { RequestCard } from "./Student";
import { useAsync, useDebounced } from "../hooks/useAsync";
import { staffApi } from "../api/requestApi";
import { STATUSES, STATUS_LABELS } from "../constants";

// Staff see only the requests for THEIR department. The server applies that rule, search and filter.
export default function Queue({ me, onOpen }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const state = useAsync(() => staffApi.queue({ q, status, page }), [q, status, page]);
  const deptName = me.department?.name;

  return (
    <div>
      <div className="flex gap-3 flex-wrap mb-3">
        <input className={inputClass + " flex-1 min-w-40"} placeholder="Search by service or details" aria-label="Search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <select className={inputClass + " flex-1 min-w-40"} aria-label="Status filter" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
      </div>
      <Async state={state} loadingText="Loading the queue...">
        {({ data, pagination }) => (
          <>
            {data.length === 0 && <Card>No requests match. New requests for {deptName} will appear here.</Card>}
            {data.map((r) => <RequestCard key={r.id} r={r} onOpen={onOpen} />)}
            <Pager pagination={pagination} onPage={setPage} />
          </>
        )}
      </Async>
    </div>
  );
}
