import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { authApi } from "../api/authApi";
import { setCsrfToken, setUnauthorizedHandler } from "../api/client";

// Holds "who is logged in" for the whole app.
//   status: "loading"        checking the cookie with the server (page load / refresh)
//           "authenticated"  user is set
//           "anonymous"      show the login screen (notice may explain why, e.g. session expired)
//           "error"          server unreachable while restoring the session: show a retry screen,
//                            NOT the login screen (we don't know yet whether the session is valid)
const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: "loading", user: null, notice: "", error: null });

  const restore = useCallback(async () => {
    setState((s) => ({ ...s, status: "loading", error: null }));
    try {
      const user = await authApi.me();
      setState({ status: "authenticated", user, notice: "", error: null });
    } catch (e) {
      if (e.status === 401) setState({ status: "anonymous", user: null, notice: "", error: null });
      else setState({ status: "error", user: null, notice: "", error: e });
    }
  }, []);

  useEffect(() => { restore(); }, [restore]);

  // Any API call that comes back "401 session expired" sends the user back to the login screen.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setCsrfToken(null);
      setState((s) => (s.status === "authenticated" ? { status: "anonymous", user: null, notice: "Your session has expired. Please log in again.", error: null } : s));
    });
    return () => setUnauthorizedHandler(() => {});
  }, []);

  const login = useCallback(async (email, password) => {
    const user = await authApi.login(email, password);
    setState({ status: "authenticated", user, notice: "", error: null });
    return user;
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout(); // if the server cannot be reached this throws and the user stays logged in
    setState({ status: "anonymous", user: null, notice: "", error: null });
  }, []);

  const value = useMemo(() => ({ ...state, login, logout, restore }), [state, login, logout, restore]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
