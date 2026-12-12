import { useEffect, useRef, useState } from "react";
import { Card, Button, Loading } from "../ui";
import { authApi } from "../api/authApi";

// Opened from the link in the verification email: /verify-email?token=...
export default function VerifyEmail({ onDone }) {
  const [state, setState] = useState({ status: "working", message: "" });
  const started = useRef(false); // the token works only once, so never send it twice

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token) { setState({ status: "failed", message: "This verification link is incomplete. Open the link from your email again." }); return; }
    authApi.verifyEmail(token).then(
      () => setState({ status: "ok", message: "" }),
      (e) => setState({ status: "failed", message: e.message }),
    );
  }, []);

  return (
    <div>
      <header className="bg-navy text-white px-4 py-3 flex justify-between">
        <b className="text-lg">University of The Gambia</b><span>Student Service Requests</span>
      </header>
      <div className="max-w-sm mx-auto mt-8 px-4">
        {state.status === "working" && <Loading text="Verifying your email..." />}
        {state.status === "ok" && (
          <Card>
            <h2 className="text-xl font-bold">Email verified</h2>
            <p className="mt-2 text-sm">Thank you. Your account is active and you can log in now.</p>
            <Button onClick={onDone}>Go to log in</Button>
          </Card>
        )}
        {state.status === "failed" && (
          <Card role="alert">
            <h2 className="text-xl font-bold">Could not verify your email</h2>
            <p className="mt-2 text-sm text-red-600">{state.message}</p>
            <Button onClick={onDone}>Back to log in</Button>
          </Card>
        )}
      </div>
    </div>
  );
}
