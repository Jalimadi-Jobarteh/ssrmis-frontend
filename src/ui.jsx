import { STATUS_COLORS, STATUS_LABELS } from "./constants";

// Small reusable pieces so we don't repeat long Tailwind class lists everywhere.

export function Badge({ status }) {
  return (
    <span className={`px-3 py-0.5 rounded-full text-xs font-semibold text-white whitespace-nowrap ${STATUS_COLORS[status]}`}>
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function Card({ children, className = "", ...rest }) {
  return (
    <div className={`bg-white border border-slate-200 rounded-xl p-4 mb-3 ${className}`} {...rest}>
      {children}
    </div>
  );
}

const BUTTON_COLORS = { navy: "bg-navy", green: "bg-green-700", red: "bg-red-600", grey: "bg-slate-500" };

export function Button({ color = "navy", small = false, className = "", ...rest }) {
  const size = small ? "px-3 py-1 text-sm" : "px-4 py-2";
  return (
    <button
      className={`${BUTTON_COLORS[color]} ${size} text-white rounded-md mr-2 mt-2 hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      {...rest}
    />
  );
}

export const inputClass = "block w-full mt-1 border border-slate-300 rounded-md p-2 bg-slate-50 font-normal";

export function Field({ label, children }) {
  return <label className="block mt-3 text-sm font-semibold">{label}{children}</label>;
}

// ----- Added for the backend connection: loading, errors and paging -----

export function Loading({ text = "Loading..." }) {
  return (
    <Card role="status" className="text-slate-500 flex items-center gap-3">
      <span className="inline-block h-4 w-4 rounded-full border-2 border-slate-300 border-t-navy animate-spin" aria-hidden="true" />
      {text}
    </Card>
  );
}

export function ErrorCard({ error, onRetry }) {
  return (
    <Card role="alert" className="border-red-300">
      <p className="text-red-600 font-semibold">{error?.message ?? "Something went wrong."}</p>
      {onRetry && <Button small color="grey" onClick={onRetry}>Try again</Button>}
    </Card>
  );
}

// Shows the right thing for an API call's state. `children` receives the loaded data.
// While reloading (new filter, next page) the old data stays visible but dimmed.
export function Async({ state, children, loadingText }) {
  if (state.error) return <ErrorCard error={state.error} onRetry={state.reload} />;
  if (state.data === null) return <Loading text={loadingText} />;
  return <div className={state.loading ? "opacity-60 transition-opacity" : ""} aria-busy={state.loading}>{children(state.data)}</div>;
}

export function Pager({ pagination, onPage }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  const { page, totalPages, total } = pagination;
  return (
    <div className="flex items-center gap-2 text-sm text-slate-500 mb-3">
      <Button small color="grey" className="!mt-0" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
      <span>Page {page} of {totalPages} ({total} total)</span>
      <Button small color="grey" className="!mt-0" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>Next</Button>
    </div>
  );
}
