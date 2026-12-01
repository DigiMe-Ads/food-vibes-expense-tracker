import { Download, KeyRound, LogOut, Smartphone } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { api, type User } from "../api";
import type { ShowToast } from "./Toast";

// Chrome/Edge/Android fire this before offering to install the PWA.
interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}

export default function Account({ user, onSignedOut, toast }: { user: User; onSignedOut: () => void; toast: ShowToast }) {
  const [oldPw, setOldPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [install, setInstall] = useState<InstallPrompt | null>(null);
  const standalone = window.matchMedia("(display-mode: standalone)").matches;

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstall(e as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.changePassword(oldPw, newPw);
      setOldPw("");
      setNewPw("");
      toast("Password changed. Other devices were signed out.");
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="page narrow">
      <div className="page-head">
        <h1>Account</h1>
      </div>

      <div className="card glass profile">
        <div className="avatar">{user.display_name.slice(0, 1).toUpperCase()}</div>
        <div>
          <strong>{user.display_name}</strong>
          <div className="muted">
            @{user.username}
            {user.role === "admin" && <span className="tag by role-tag">Admin</span>}
          </div>
        </div>
        <button type="button" className="btn btn-glass push" onClick={onSignedOut}>
          <LogOut size={18} /> Sign out
        </button>
      </div>

      {!standalone && (
        <div className="card glass">
          <h3>
            <Smartphone size={18} /> Install the app
          </h3>
          {install ? (
            <>
              <p className="muted">Add Expense Tracker to your home screen for quick, full-screen access.</p>
              <button type="button" className="btn btn-primary" onClick={() => install.prompt().then(() => setInstall(null))}>
                <Download size={18} /> Install
              </button>
            </>
          ) : (
            <p className="muted">
              On iPhone: tap <strong>Share</strong> then <strong>Add to Home Screen</strong>. On Android or desktop Chrome: use the browser menu and
              choose <strong>Install app</strong>.
            </p>
          )}
        </div>
      )}

      <form className="card glass" onSubmit={changePassword}>
        <h3>
          <KeyRound size={18} /> Change password
        </h3>
        <label className="field">
          <span>Current password</span>
          <input type="password" value={oldPw} onChange={e => setOldPw(e.target.value)} autoComplete="current-password" required />
        </label>
        <label className="field">
          <span>New password</span>
          <input type="password" value={newPw} onChange={e => setNewPw(e.target.value)} autoComplete="new-password" minLength={8} required />
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy && <span className="spinner sm" />} Update password
        </button>
      </form>
    </section>
  );
}
