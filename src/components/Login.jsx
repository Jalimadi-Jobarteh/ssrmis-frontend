import { useEffect, useState } from "react";
import { Card, Button, Field, inputClass } from "../ui";
import { useAuth } from "../context/AuthContext";
import { authApi } from "../api/authApi";
import { catalogApi } from "../api/catalogApi";
import { registrationProblem } from "../utils/validators";

export default function Login() {
  const { login, notice } = useAuth();
  const [mode, setMode] = useState("login"); // "login" | "register" | "sent"
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [policy, setPolicy] = useState(null); // public settings from the server (allowed email domains)
  const [sentTo, setSentTo] = useState({ email: "", verificationRequired: true });

  useEffect(() => { catalogApi.publicConfig().then(setPolicy).catch(() => {}); }, []);

  const domains = policy?.allowedEmailDomains ?? [];
  const reset = (next) => { setMode(next); setErr(""); setInfo(""); setNeedsVerification(false); setPass(""); setConfirm(""); };

  async function doLogin() {
    setErr(""); setInfo(""); setNeedsVerification(false);
    if (!email.trim() || !pass) return setErr("Enter your email and password.");
    setBusy(true);
    try {
      await login(email.trim().toLowerCase(), pass); // on success the app switches screen by itself
    } catch (e) {
      setErr(e.message);
      setNeedsVerification(e.code === "EMAIL_NOT_VERIFIED");
      setBusy(false);
    }
  }

  async function doRegister() {
    setErr("");
    const problem = registrationProblem({ name, email, password: pass, confirm }, domains);
    if (problem) return setErr(problem);
    setBusy(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const result = await authApi.register({ name: name.trim(), email: cleanEmail, password: pass, confirmPassword: confirm });
      setSentTo({ email: cleanEmail, verificationRequired: result.verificationRequired });
      setMode("sent");
      setPass(""); setConfirm("");
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function resend(address) {
    setErr(""); setInfo(""); setBusy(true);
    try {
      await authApi.resendVerification(address);
      setInfo("If that account is waiting for verification, a new email has been sent.");
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  const submit = (e) => { e.preventDefault(); if (!busy) (mode === "register" ? doRegister() : doLogin()); };

  return (
    <div>
      <header className="bg-navy text-white px-4 py-3 flex justify-between">
        <b className="text-lg">University of The Gambia</b><span>Student Service Requests</span>
      </header>
      <div className="max-w-sm mx-auto mt-8 px-4">
        {notice && mode === "login" && <Card role="alert" className="border-amber-400 bg-amber-50 text-sm">{notice}</Card>}

        {mode === "sent" ? (
          <Card>
            <h2 className="text-xl font-bold">Account created</h2>
            {sentTo.verificationRequired ? (
              <p className="mt-2 text-sm">
                We sent a verification link to <b>{sentTo.email}</b>. Open it to activate your account, then log in.
                The link works once and expires after 24 hours.
              </p>
            ) : (
              <p className="mt-2 text-sm">Your account is ready. You can log in now.</p>
            )}
            {info && <p className="text-green-700 text-sm mt-2">{info}</p>}
            {err && <p className="text-red-600 text-sm mt-2" role="alert">{err}</p>}
            <Button onClick={() => reset("login")}>Go to log in</Button>
            {sentTo.verificationRequired && <Button color="grey" disabled={busy} onClick={() => resend(sentTo.email)}>Resend email</Button>}
          </Card>
        ) : (
          <Card>
            <form onSubmit={submit} noValidate>
              <h2 className="text-xl font-bold">{mode === "register" ? "Create student account" : "Log in"}</h2>
              {mode === "register" && <Field label="Full name"><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>}
              <Field label="Email">
                <input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              </Field>
              {mode === "register" && domains.length > 0 && <p className="text-xs text-slate-500 mt-1">Use your university email ({domains.map((d) => "@" + d).join(", ")}).</p>}
              <Field label="Password">
                <input className={inputClass} type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete={mode === "register" ? "new-password" : "current-password"} />
              </Field>
              {mode === "register" && (
                <>
                  <p className="text-xs text-slate-500 mt-1">At least 10 characters, with a letter and a number.</p>
                  <Field label="Confirm password">
                    <input className={inputClass} type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
                  </Field>
                </>
              )}
              {err && <p className="text-red-600 text-sm mt-2" role="alert">{err}</p>}
              {info && <p className="text-green-700 text-sm mt-2">{info}</p>}
              <Button type="submit" disabled={busy}>{busy ? "Please wait..." : mode === "register" ? "Create account" : "Log in"}</Button>
              {needsVerification && <Button type="button" color="grey" disabled={busy} onClick={() => resend(email.trim().toLowerCase())}>Resend verification email</Button>}
            </form>
            <p className="text-sm text-slate-500 mt-3">
              <button type="button" className="underline" onClick={() => reset(mode === "register" ? "login" : "register")}>
                {mode === "register" ? "I already have an account" : "Create a student account"}
              </button>
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}
