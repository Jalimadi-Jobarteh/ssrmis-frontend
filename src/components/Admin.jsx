import { useEffect, useState } from "react";
import { Card, Button, Field, inputClass, Async, Pager } from "../ui";
import { RequestCard } from "./Student";
import { useAsync, useDebounced } from "../hooks/useAsync";
import { adminApi } from "../api/adminApi";
import { STATUSES, STATUS_LABELS, AUDIT_ACTIONS } from "../constants";
import { formatDate, prettyAction, describeMetadata } from "../utils/format";

const th = "p-2";
const td = "p-2 align-top";

// ---------------------------------------------------------------- Dashboard
export function Dashboard() {
  const state = useAsync(() => adminApi.dashboard(), []); // every number is counted by the database
  return (
    <Async state={state} loadingText="Loading statistics...">
      {(d) => {
        const biggest = Math.max(1, ...d.byService.map((s) => s.count));
        const stats = [["Total requests", d.totals.total], ["Outstanding", d.totals.outstanding], ["Approved", d.totals.approved], ["Rejected", d.totals.rejected]];
        return (
          <div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
              {stats.map(([label, n]) => (
                <Card key={label} className="!mb-0"><b className="block text-3xl text-navy">{n}</b>{label}</Card>
              ))}
            </div>
            <Card>
              <h3 className="font-semibold mb-2">Requests by service</h3>
              {d.byService.map((s) => (
                <div key={s.serviceId} className="mb-2">
                  {s.name} ({s.count})
                  <div className="h-2.5 bg-navy rounded" style={{ width: `${(s.count / biggest) * 100}%` }} />
                </div>
              ))}
            </Card>
            <Card className="overflow-x-auto">
              <h3 className="font-semibold mb-2">Requests by department</h3>
              <table className="w-full text-sm text-left">
                <thead><tr><th className={th}>Department</th><th className={th}>Total</th><th className={th}>Outstanding</th></tr></thead>
                <tbody>
                  {d.byDepartment.map((x) => (
                    <tr key={x.departmentId} className="border-t border-slate-200"><td className={td}>{x.name}</td><td className={td}>{x.total}</td><td className={td}>{x.outstanding}</td></tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Card>
              <h3 className="font-semibold mb-2">Accounts</h3>
              <p className="text-sm">{d.users.students} students, {d.users.staff} staff, {d.users.admins} administrators (active)</p>
            </Card>
          </div>
        );
      }}
    </Async>
  );
}

// ---------------------------------------------------------------- All requests (read-only monitoring)
export function AllRequests({ onOpen }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const depts = useAsync(() => adminApi.departments(), []);
  const services = useAsync(() => adminApi.services(), []);
  const state = useAsync(() => adminApi.requests({ q, status, departmentId, serviceId, page }), [q, status, departmentId, serviceId, page]);
  const change = (setter) => (e) => { setter(e.target.value); setPage(1); };

  return (
    <div>
      <div className="flex gap-3 flex-wrap mb-3">
        <input className={inputClass + " flex-1 min-w-40"} placeholder="Search by service, details, student or number" aria-label="Search" value={search} onChange={change(setSearch)} />
        <select className={inputClass + " flex-1 min-w-32"} aria-label="Status filter" value={status} onChange={change(setStatus)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
        <select className={inputClass + " flex-1 min-w-32"} aria-label="Department filter" value={departmentId} onChange={change(setDepartmentId)}>
          <option value="">All departments</option>
          {(depts.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <select className={inputClass + " flex-1 min-w-32"} aria-label="Service filter" value={serviceId} onChange={change(setServiceId)}>
          <option value="">All services</option>
          {(services.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      <Async state={state} loadingText="Loading requests...">
        {({ data, pagination }) => (
          <>
            {data.length === 0 && <Card>No requests match these filters.</Card>}
            {data.map((r) => <RequestCard key={r.id} r={r} onOpen={onOpen} />)}
            <Pager pagination={pagination} onPage={setPage} />
          </>
        )}
      </Async>
    </div>
  );
}

// ---------------------------------------------------------------- Users
export function Users({ me, notify }) {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const users = useAsync(() => adminApi.users({ q, role, page }), [q, role, page]);
  const depts = useAsync(() => adminApi.departments(), []);

  return (
    <Card className="overflow-x-auto">
      <h3 className="font-semibold mb-2">User accounts</h3>
      <div className="flex gap-3 flex-wrap mb-2">
        <input className={inputClass + " flex-1 min-w-40"} placeholder="Search name or email" aria-label="Search users" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <select className={inputClass + " flex-1 min-w-32"} aria-label="Role filter" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}>
          <option value="">All roles</option>
          {["STUDENT", "STAFF", "ADMIN"].map((r) => <option key={r} value={r}>{r.toLowerCase()}</option>)}
        </select>
      </div>
      <Async state={users} loadingText="Loading users...">
        {({ data, pagination }) => (
          <>
            <table className="w-full text-sm text-left">
              <thead><tr><th className={th}>Name</th><th className={th}>Email</th><th className={th}>Role</th><th className={th}>Account</th></tr></thead>
              <tbody>
                {data.map((u) => <UserRow key={u.id} u={u} me={me} depts={depts.data ?? []} notify={notify} onChanged={users.reload} />)}
              </tbody>
            </table>
            <Pager pagination={pagination} onPage={setPage} />
          </>
        )}
      </Async>
    </Card>
  );
}

function UserRow({ u, me, depts, notify, onChanged }) {
  const [role, setRole] = useState(u.role);
  const [dept, setDept] = useState(u.departmentId ?? "");
  const [busy, setBusy] = useState(false);
  const self = u.id === me.id;
  // When the server sends fresh data, show it.
  useEffect(() => { setRole(u.role); setDept(u.departmentId ?? ""); }, [u.role, u.departmentId]);

  const roleChanged = role !== u.role;
  const deptChanged = role === "STAFF" && !roleChanged && Number(dept) !== u.departmentId;
  const dirty = roleChanged || deptChanged;

  async function run(fn, okMessage) {
    setBusy(true);
    try { await fn(); notify(okMessage); onChanged(); } catch (e) { notify(e.message, "error"); } finally { setBusy(false); }
  }

  function save() {
    if (role === "STAFF" && !dept) return notify("Choose a department for staff members.", "error");
    if (roleChanged) return run(() => adminApi.changeRole(u.id, { role, departmentId: role === "STAFF" ? Number(dept) : undefined }), "Role updated");
    return run(() => adminApi.changeDepartment(u.id, Number(dept)), "Department updated");
  }
  function toggleActive() {
    const verb = u.isActive ? "disable" : "enable";
    if (!window.confirm(`Do you want to ${verb} ${u.name}'s account?${u.isActive ? " They will be logged out immediately." : ""}`)) return;
    run(() => adminApi.setActive(u.id, !u.isActive), u.isActive ? "Account disabled" : "Account enabled");
  }

  return (
    <tr className="border-t border-slate-200">
      <td className={td}>{u.name}{self && <span className="text-slate-500"> (you)</span>}</td>
      <td className={td}>{u.email}{!u.emailVerified && <span className="block text-xs text-amber-700">email not verified</span>}</td>
      <td className={td}>
        <select value={role} disabled={self || busy} aria-label={`Role of ${u.name}`} onChange={(e) => setRole(e.target.value)} className="border border-slate-300 rounded p-1">
          {["STUDENT", "STAFF", "ADMIN"].map((r) => <option key={r} value={r}>{r.toLowerCase()}</option>)}
        </select>
        {role === "STAFF" && (
          <select value={dept} disabled={self || busy} aria-label={`Department of ${u.name}`} onChange={(e) => setDept(e.target.value)} className="border border-slate-300 rounded p-1 ml-1">
            <option value="">department...</option>
            {depts.filter((d) => d.isActive || d.id === u.departmentId).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        )}
        {dirty && <Button small className="!mt-0 !ml-1" disabled={busy} onClick={save}>Save</Button>}
      </td>
      <td className={td}>
        {u.isActive ? "Active" : <span className="text-red-600">Disabled</span>}
        {!self && <Button small color="grey" className="!mt-0 !ml-2" disabled={busy} onClick={toggleActive}>{u.isActive ? "Disable" : "Enable"}</Button>}
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------- Departments
export function Departments({ notify }) {
  const state = useAsync(() => adminApi.departments(), []);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    if (name.trim().length < 2) return notify("Enter a department name.", "error");
    setBusy(true);
    try { await adminApi.createDepartment(name.trim()); notify("Department created"); setName(""); state.reload(); }
    catch (e) { notify(e.message, "error"); } finally { setBusy(false); }
  }

  return (
    <div>
      <Card>
        <h3 className="font-semibold">Add a department</h3>
        <Field label="Name"><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Button small disabled={busy} onClick={create}>Add department</Button>
      </Card>
      <Card className="overflow-x-auto">
        <h3 className="font-semibold mb-2">Departments</h3>
        <Async state={state} loadingText="Loading departments...">
          {(list) => (
            <table className="w-full text-sm text-left">
              <thead><tr><th className={th}>Name</th><th className={th}>Staff</th><th className={th}>Services</th><th className={th}>Status</th></tr></thead>
              <tbody>{list.map((d) => <DepartmentRow key={d.id} d={d} notify={notify} onChanged={state.reload} />)}</tbody>
            </table>
          )}
        </Async>
      </Card>
    </div>
  );
}

function DepartmentRow({ d, notify, onChanged }) {
  const [name, setName] = useState(d.name);
  const [busy, setBusy] = useState(false);
  useEffect(() => setName(d.name), [d.name]);

  async function run(changes, ok) {
    setBusy(true);
    try { await adminApi.updateDepartment(d.id, changes); notify(ok); onChanged(); } catch (e) { notify(e.message, "error"); } finally { setBusy(false); }
  }
  return (
    <tr className="border-t border-slate-200">
      <td className={td}>
        <input className="border border-slate-300 rounded p-1" aria-label={`Name of ${d.name}`} value={name} onChange={(e) => setName(e.target.value)} />
        {name.trim() !== d.name && <Button small className="!mt-0 !ml-1" disabled={busy || name.trim().length < 2} onClick={() => run({ name: name.trim() }, "Department renamed")}>Save</Button>}
      </td>
      <td className={td}>{d.staffCount}</td>
      <td className={td}>{d.serviceCount}</td>
      <td className={td}>
        {d.isActive ? "Active" : <span className="text-red-600">Disabled</span>}
        <Button small color="grey" className="!mt-0 !ml-2" disabled={busy} onClick={() => run({ isActive: !d.isActive }, d.isActive ? "Department disabled" : "Department enabled")}>{d.isActive ? "Disable" : "Enable"}</Button>
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------- Services (and routing)
export function Services({ notify }) {
  const services = useAsync(() => adminApi.services(), []);
  const depts = useAsync(() => adminApi.departments(), []);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [busy, setBusy] = useState(false);
  const active = (depts.data ?? []).filter((d) => d.isActive);

  async function create() {
    if (name.trim().length < 2) return notify("Enter a service name.", "error");
    const dep = Number(departmentId || active[0]?.id);
    if (!dep) return notify("Choose a department.", "error");
    setBusy(true);
    try { await adminApi.createService({ name: name.trim(), description: description.trim(), departmentId: dep }); notify("Service created"); setName(""); setDescription(""); services.reload(); depts.reload(); }
    catch (e) { notify(e.message, "error"); } finally { setBusy(false); }
  }

  return (
    <div>
      <Card>
        <h3 className="font-semibold">Which department handles each service?</h3>
        <p className="text-sm text-slate-500 mt-1">New requests go to the department you choose here. Requests that already exist stay with the department they were sent to.</p>
      </Card>
      <Async state={services} loadingText="Loading services...">
        {(list) => list.map((s) => <ServiceRow key={s.id} s={s} depts={depts.data ?? []} notify={notify} onChanged={() => { services.reload(); depts.reload(); }} />)}
      </Async>
      <Card>
        <h3 className="font-semibold">Add a service</h3>
        <Field label="Name"><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Description"><input className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <Field label="Department">
          <select className={inputClass} value={departmentId || active[0]?.id || ""} onChange={(e) => setDepartmentId(e.target.value)}>
            {active.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </Field>
        <Button small disabled={busy} onClick={create}>Add service</Button>
      </Card>
    </div>
  );
}

function ServiceRow({ s, depts, notify, onChanged }) {
  const [dept, setDept] = useState(s.departmentId);
  const [busy, setBusy] = useState(false);
  useEffect(() => setDept(s.departmentId), [s.departmentId]);

  async function run(changes, ok) {
    setBusy(true);
    try { await adminApi.updateService(s.id, changes); notify(ok); onChanged(); } catch (e) { notify(e.message, "error"); } finally { setBusy(false); }
  }
  return (
    <Card>
      <div className="flex justify-between gap-3 flex-wrap">
        <div><b>{s.name}</b>{!s.isActive && <span className="text-red-600 text-sm"> (disabled)</span>}<br /><span className="text-sm text-slate-500">{s.description}</span></div>
        <Button small color="grey" className="!mt-0" disabled={busy} onClick={() => run({ isActive: !s.isActive }, s.isActive ? "Service disabled" : "Service enabled")}>{s.isActive ? "Disable" : "Enable"}</Button>
      </div>
      <label className="block mt-2 text-sm font-semibold">
        Department
        <select className={inputClass} value={dept} disabled={busy} onChange={(e) => setDept(Number(e.target.value))}>
          {depts.filter((d) => d.isActive || d.id === s.departmentId).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>
      {Number(dept) !== s.departmentId && <Button small disabled={busy} onClick={() => run({ departmentId: Number(dept) }, "Routing saved")}>Save routing</Button>}
    </Card>
  );
}

// ---------------------------------------------------------------- Audit trail
export function Audit() {
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const state = useAsync(() => adminApi.auditLogs({ action, page }), [action, page]);
  return (
    <Card className="overflow-x-auto">
      <h3 className="font-semibold mb-2">Audit trail</h3>
      <p className="text-sm text-slate-500 mb-2">Important actions in the system. Entries cannot be edited or deleted.</p>
      <select className={inputClass + " max-w-xs mb-2"} aria-label="Action filter" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}>
        <option value="">All actions</option>
        {AUDIT_ACTIONS.map((a) => <option key={a} value={a}>{prettyAction(a)}</option>)}
      </select>
      <Async state={state} loadingText="Loading audit trail...">
        {({ data, pagination }) => (
          <>
            <table className="w-full text-sm text-left">
              <thead><tr><th className={th}>When</th><th className={th}>Who</th><th className={th}>Action</th><th className={th}>Target</th><th className={th}>Details</th></tr></thead>
              <tbody>
                {data.map((l) => (
                  <tr key={l.id} className="border-t border-slate-200">
                    <td className={td + " whitespace-nowrap"}>{formatDate(l.createdAt)}</td>
                    <td className={td}>{l.actor ? `${l.actor.name} (${l.actor.role.toLowerCase()})` : "system / anonymous"}</td>
                    <td className={td}>{prettyAction(l.action)}</td>
                    <td className={td}>{l.entityType ? `${l.entityType} ${l.entityId ?? ""}` : ""}</td>
                    <td className={td + " text-slate-500 break-words max-w-xs"}>{describeMetadata(l.metadata)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.length === 0 && <p className="text-sm text-slate-500 mt-2">No entries.</p>}
            <Pager pagination={pagination} onPage={setPage} />
          </>
        )}
      </Async>
    </Card>
  );
}
