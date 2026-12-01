import { KeyRound, LogOut } from "lucide-react";
import { type FormEvent, useState } from "react";
import { api, type User } from "../api";

/** Shown after the admin creates or resets an account: the temporary password must be replaced. */
export default function NewPasswordScreen({ user, onDone, onSignOut }: { user: User; onDone: () => void; onSignOut: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (next !== confirm) {
      setError("New passwords don't match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.changePassword(current, next);
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="center-screen">
      <form className="auth-card glass" onSubmit={submit}>
        <img src="/logo.png" alt="Food Vibes" className="auth-logo" />
        <h1>Choose your password</h1>
        <p className="muted">Hi {user.display_name}. Replace the temporary password you were given with your own.</p>

        <label className="field">
          <span>Temporary password</span>
          <input type="password" value={current} onChange={e => setCurrent(e.target.value)} autoComplete="current-password" required />
        </label>
        <label className="field">
          <span>New password</span>
          <input type="password" value={next} onChange={e => setNext(e.target.value)} autoComplete="new-password" minLength={8} required />
        </label>
        <label className="field">
          <span>Confirm new password</span>
          <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="new-password" required />
        </label>

        {error && <div className="alert">{error}</div>}

        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? <span className="spinner sm" /> : <KeyRound size={18} />}
          Save password
        </button>
        <button type="button" className="btn btn-glass btn-block" onClick={onSignOut}>
          <LogOut size={18} /> Sign out
        </button>
      </form>
    </div>
  );
}
