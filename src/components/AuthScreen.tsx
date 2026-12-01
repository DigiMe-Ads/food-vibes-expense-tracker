import { Eye, EyeOff, LogIn } from "lucide-react";
import { type FormEvent, useState } from "react";
import { api, type User } from "../api";

// Accounts are created by the admin; there is no public sign-up.
export default function AuthScreen({ onAuthed }: { onAuthed: (u: User) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      onAuthed(await api.signIn(username, password));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center-screen">
      <form className="auth-card glass" onSubmit={submit}>
        <img src="/logo.png" alt="Food Vibes" className="auth-logo" />
        <h1>Expense Tracker</h1>
        <p className="muted">Sign in to the Food Vibes ledger.</p>

        <label className="field">
          <span>Username</span>
          <input
            value={username}
            onChange={e => setUsername(e.target.value.toLowerCase().replace(/\s/g, ""))}
            placeholder="e.g. nimal"
            autoComplete="username"
            autoCapitalize="none"
            required
          />
        </label>
        <label className="field">
          <span>Password</span>
          <div className="input-icon">
            <input
              type={showPw ? "text" : "password"}
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
            <button type="button" className="icon-btn" onClick={() => setShowPw(s => !s)} aria-label={showPw ? "Hide password" : "Show password"}>
              {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </label>

        {error && <div className="alert">{error}</div>}

        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? <span className="spinner sm" /> : <LogIn size={18} />}
          Sign in
        </button>
        <p className="hint">Need an account? Ask the Food Vibes admin to create one for you.</p>
      </form>
    </div>
  );
}
