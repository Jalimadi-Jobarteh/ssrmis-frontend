import { useCallback, useEffect, useRef, useState } from "react";

// Runs an async function (an API call) and tracks { data, error, loading }.
// When `deps` change it runs again; answers from outdated calls are ignored.
// `reload()` runs it again on demand (for example after saving something).
export function useAsync(fn, deps) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    const mine = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    fn().then(
      (data) => { if (mine === latest.current) setState({ data, error: null, loading: false }); },
      (error) => { if (mine === latest.current) setState({ data: null, error, loading: false }); },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}

// Waits until the value stops changing for `ms` (so typing in a search box does not call the API on every key).
export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
