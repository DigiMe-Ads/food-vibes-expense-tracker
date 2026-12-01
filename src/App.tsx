import { BarChart3, Home, Plus, ShieldCheck, UserRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, type Expense, getToken, SESSION_EXPIRED, type User } from "./api";
import Account from "./components/Account";
import Admin from "./components/Admin";
import AuthScreen from "./components/AuthScreen";
import ExpenseForm from "./components/ExpenseForm";
import Expenses from "./components/Expenses";
import NewPasswordScreen from "./components/NewPasswordScreen";
import Reports from "./components/Reports";
import { Toast, useToast } from "./components/Toast";
import { useCategories } from "./components/useCategories";

type Tab = "home" | "reports" | "admin" | "account";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(() => !!getToken());
  const [tab, setTab] = useState<Tab>("home");
  const [editing, setEditing] = useState<Expense | "new" | null>(null);
  const [version, setVersion] = useState(0); // bump to make lists reload after a save
  const toast = useToast();
  const ready = !!user && !user.must_change_password;
  const isAdmin = user?.role === "admin";
  const { categories, reload: reloadCategories } = useCategories(ready);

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
      reloadCategories(); // category totals changed
      toast.show(msg);
    },
    [toast, reloadCategories],
  );

  async function signOut() {
    await api.signOut();
    setUser(null);
    setTab("home");
  }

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
      ) : user.must_change_password ? (
        <NewPasswordScreen user={user} onDone={() => setUser({ ...user, must_change_password: false })} onSignOut={signOut} />
      ) : (
        <div className="shell">
          <header className="topbar glass">
            <img src="/logo.png" alt="Food Vibes" className="topbar-logo" />
            <span className="topbar-title">Expense Tracker</span>
            <nav className="topnav">
              <TabButton icon={<Home size={18} />} label="Transactions" active={tab === "home"} onClick={() => setTab("home")} />
              <TabButton icon={<BarChart3 size={18} />} label="Reports" active={tab === "reports"} onClick={() => setTab("reports")} />
              {isAdmin && <TabButton icon={<ShieldCheck size={18} />} label="Admin" active={tab === "admin"} onClick={() => setTab("admin")} />}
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
            {tab === "home" && (
              <Expenses
                version={version}
                categories={categories}
                onEdit={e => (e.can_edit ? setEditing(e) : toast.show(`Only ${e.added_by} or the admin can edit this entry.`, "error"))}
                onAdd={() => setEditing("new")}
                onChanged={msg => onSaved(msg)}
                toast={toast.show}
              />
            )}
            {tab === "reports" && <Reports version={version} />}
            {tab === "admin" && isAdmin && (
              <Admin user={user} categories={categories} onCategoriesChanged={reloadCategories} toast={toast.show} />
            )}
            {tab === "account" && <Account user={user} onSignedOut={signOut} toast={toast.show} />}
          </main>

          <nav className={`bottomnav glass ${isAdmin ? "five" : ""}`}>
            <TabButton icon={<Home size={22} />} label="Transactions" active={tab === "home"} onClick={() => setTab("home")} />
            {isAdmin && <TabButton icon={<BarChart3 size={22} />} label="Reports" active={tab === "reports"} onClick={() => setTab("reports")} />}
            <button type="button" className="fab" aria-label="Add expense or income" onClick={() => setEditing("new")}>
              <Plus size={26} />
            </button>
            {isAdmin ? (
              <TabButton icon={<ShieldCheck size={22} />} label="Admin" active={tab === "admin"} onClick={() => setTab("admin")} />
            ) : (
              <TabButton icon={<BarChart3 size={22} />} label="Reports" active={tab === "reports"} onClick={() => setTab("reports")} />
            )}
            {isAdmin && <TabButton icon={<UserRound size={22} />} label="Account" active={tab === "account"} onClick={() => setTab("account")} />}
          </nav>

          {editing && (
            <ExpenseForm
              expense={editing === "new" ? null : editing}
              categories={categories}
              onClose={() => setEditing(null)}
              onSaved={onSaved}
            />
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
