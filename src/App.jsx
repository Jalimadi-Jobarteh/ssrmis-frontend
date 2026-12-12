import { useState, useCallback, useRef } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import ErrorBoundary from "./components/ErrorBoundary";
import Login from "./components/Login";
import VerifyEmail from "./components/VerifyEmail";
import { MyRequests, NewRequest } from "./components/Student";
import RequestDetail from "./components/RequestDetail";
import Queue from "./components/Queue";
import { Dashboard, AllRequests, Users, Departments, Services, Audit } from "./components/Admin";
import { Card, Button, Loading } from "./ui";

// Each role gets its own tabs: [id, label].
// (Hiding a tab is only a convenience. The server refuses anything the role may not do.)
const TABS = {
  STUDENT: [["mine", "My requests"], ["new", "New request"]],
  STAFF: [["queue", "Request queue"]],
  ADMIN: [["dash", "Dashboard"], ["requests", "All requests"], ["users", "Users"], ["departments", "Departments"], ["services", "Services"], ["audit", "Audit trail"]],
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </ErrorBoundary>
  );
}

function Shell() {
  const { status, user, error, restore, logout } = useAuth();
  const [tab, setTab] = useState("");
  const [openId, setOpenId] = useState(null);
  const [toast, setToast] = useState({ text: "", kind: "info" });
  const [path, setPath] = useState(window.location.pathname);
  const [lastUserId, setLastUserId] = useState(null);
  const timer = useRef(null);

  const notify = useCallback((text, kind = "info") => {
    setToast({ text, kind });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast({ text: "", kind: "info" }), kind === "error" ? 5000 : 3000);
  }, []);

  // When a different person logs in, start on the first tab of their role.
  if (user && user.id !== lastUserId) {
    setLastUserId(user.id);
    setTab(TABS[user.role][0][0]);
    setOpenId(null);
  }
  if (!user && lastUserId) setLastUserId(null);

  async function doLogout() {
    try { await logout(); } catch (e) { notify(e.message, "error"); }
  }

  // The link from the verification email lands here.
  if (path === "/verify-email") {
    return <><VerifyEmail onDone={() => { window.history.replaceState({}, "", "/"); setPath("/"); }} /><Toast {...toast} /></>;
  }

  if (status === "loading") {
    return <><Header /><main className="max-w-sm mx-auto mt-8 px-4"><Loading text="Checking your session..." /></main></>;
  }

  // The server could not be reached while restoring the session.
  if (status === "error") {
    return (
      <>
        <Header />
        <main className="max-w-sm mx-auto mt-8 px-4">
          <Card role="alert" className="border-red-300">
            <p className="text-red-600 font-semibold">{error?.message}</p>
            <Button small color="grey" onClick={restore}>Try again</Button>
          </Card>
        </main>
      </>
    );
  }

  if (status !== "authenticated") return <><Login /><Toast {...toast} /></>;

  const me = user;
  const dept = me.department?.name;

  let screen;
  if (openId) screen = <RequestDetail me={me} id={openId} onBack={() => setOpenId(null)} notify={notify} />;
  else if (tab === "mine") screen = <MyRequests onOpen={setOpenId} />;
  else if (tab === "new") screen = <NewRequest notify={notify} onDone={() => setTab("mine")} />;
  else if (tab === "queue") screen = <Queue me={me} onOpen={setOpenId} />;
  else if (tab === "dash") screen = <Dashboard />;
  else if (tab === "requests") screen = <AllRequests onOpen={setOpenId} />;
  else if (tab === "users") screen = <Users me={me} notify={notify} />;
  else if (tab === "departments") screen = <Departments notify={notify} />;
  else if (tab === "services") screen = <Services notify={notify} />;
  else if (tab === "audit") screen = <Audit />;

  return (
    <div>
      <header className="bg-navy text-white px-4 py-3 flex justify-between items-center flex-wrap gap-2">
        <div>
          <b className="text-lg">UTG Service Requests</b><br />
          <small>{me.name} ({me.role.toLowerCase()}{dept ? ", " + dept : ""})</small>
        </div>
        <button onClick={doLogout} className="border border-white rounded-md px-3 py-1">Log out</button>
      </header>

      <main className="max-w-4xl mx-auto p-4">
        <nav className="flex flex-wrap gap-1 mb-4 border-b-2 border-slate-200">
          {TABS[me.role].map(([id, label]) => (
            <button
              key={id}
              onClick={() => { setTab(id); setOpenId(null); }}
              className={`px-4 py-2 -mb-0.5 border-b-4 ${tab === id ? "border-navy text-navy font-semibold" : "border-transparent text-slate-500"}`}
            >
              {label}
            </button>
          ))}
        </nav>
        {screen}
      </main>
      <Toast {...toast} />
    </div>
  );
}

function Header() {
  return (
    <header className="bg-navy text-white px-4 py-3 flex justify-between">
      <b className="text-lg">University of The Gambia</b><span>Student Service Requests</span>
    </header>
  );
}

function Toast({ text, kind }) {
  if (!text) return null;
  const color = kind === "error" ? "bg-red-700" : "bg-slate-900";
  return <div role="status" className={`fixed bottom-5 left-1/2 -translate-x-1/2 ${color} text-white px-5 py-2 rounded-lg z-10 max-w-[90%]`}>{text}</div>;
}
