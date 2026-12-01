import { BarChart3, Home, Plus, UserRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, type Expense, getToken, SESSION_EXPIRED, type User } from "./api";
import Account from "./components/Account";
import AuthScreen from "./components/AuthScreen";
import ExpenseForm from "./components/ExpenseForm";
import Expenses from "./components/Expenses";
import Reports from "./components/Reports";
import { Toast, useToast } from "./components/Toast";

type Tab = "home" | "reports" | "account";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(() => !!getToken());
  const [tab, setTab] = useState<Tab>("home");
  const [editing, setEditing] = useState<Expense | "new" | null>(null);
  const [version, setVersion] = useState(0); // bump to make lists reload after a save
  const toast = useToast();

  useEffect(() => {
    if (!getToken()) return;
    api.me().then(setUser).catch(() => setUser(null)).finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      toast.show("Your session expired. Please sign in again.", "error");
    };
    window.addEventListener(SESSION_EXPIRED, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED, onExpired);
  }, [toast]);

  const onSaved = useCallback(
    (msg: string) => {
      setEditing(null);
      setVersion(v => v + 1);
      toast.show(msg);
    },
    [toast],
  );

  if (booting) {
    return (
      <div className="center-screen">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <>
      <div className="bg-orbs" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>

      {!user ? (
        <AuthScreen onAuthed={setUser} />
      ) : (
        <div className="shell">
          <header className="topbar glass">
            <img src="/logo.png" alt="Food Vibes" className="topbar-logo" />
            <span className="topbar-title">Expense Tracker</span>
            <nav className="topnav">
              <TabButton icon={<Home size={18} />} label="Transactions" active={tab === "home"} onClick={() => setTab("home")} />
              <TabButton icon={<BarChart3 size={18} />} label="Reports" active={tab === "reports"} onClick={() => setTab("reports")} />
              <TabButton icon={<UserRound size={18} />} label="Account" active={tab === "account"} onClick={() => setTab("account")} />
            </nav>
            <button type="button" className="btn btn-primary topbar-add" onClick={() => setEditing("new")}>
              <Plus size={18} /> Add entry
            </button>
            <button
              type="button"
              className={`icon-btn topbar-account ${tab === "account" ? "active" : ""}`}
              aria-label="Account"
              onClick={() => setTab("account")}
            >
              <UserRound size={22} />
            </button>
          </header>

          <main className="content">
            {tab === "home" && <Expenses
                version={version}
                onEdit={e => (e.mine ? setEditing(e) : toast.show(`Only ${e.added_by} can edit this entry.`, "error"))}
                onAdd={() => setEditing("new")}
              />}
            {tab === "reports" && <Reports version={version} />}
            {tab === "account" && <Account user={user} onSignedOut={() => setUser(null)} toast={toast.show} />}
          </main>

          <nav className="bottomnav glass">
            <TabButton icon={<Home size={22} />} label="Transactions" active={tab === "home"} onClick={() => setTab("home")} />
            <button type="button" className="fab" aria-label="Add expense or income" onClick={() => setEditing("new")}>
              <Plus size={26} />
            </button>
            <TabButton icon={<BarChart3 size={22} />} label="Reports" active={tab === "reports"} onClick={() => setTab("reports")} />
          </nav>

          {editing && (
            <ExpenseForm expense={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={onSaved} />
          )}
        </div>
      )}

      <Toast state={toast.state} />
    </>
  );
}

function TabButton(props: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`tab ${props.active ? "active" : ""}`} onClick={props.onClick}>
      {props.icon}
      <span>{props.label}</span>
    </button>
  );
}
