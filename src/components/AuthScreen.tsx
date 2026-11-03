import { Eye, EyeOff, LogIn, UserPlus } from "lucide-react";
import { type FormEvent, useState } from "react";
import { api, type User } from "../api";

export default function AuthScreen({ onAuthed }: { onAuthed: (u: User) => void }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const signup = mode === "signup";

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (signup && password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      onAuthed(signup ? await api.signUp(username, password, displayName) : await api.signIn(username, password));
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
        <p className="muted">{signup ? "Create your account to start tracking." : "Sign in to track your expenses."}</p>

        <div className="segmented" role="tablist">
          <button type="button" className={!signup ? "active" : ""} onClick={() => setMode("signin")}>
            Sign in
          </button>
          <button type="button" className={signup ? "active" : ""} onClick={() => setMode("signup")}>
            Create account
          </button>
        </div>

        {signup && (
          <label className="field">
            <span>Your name</span>
            <input value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="e.g. Nimal Perera" autoComplete="name" />
          </label>
        )}
        <label className="field">
          <span>Username</span>
          <input
            value={username}
            onChange={e => setUsername(e.target.value.toLowerCase().replace(/\s/g, ""))}
            placeholder="e.g. nimal"
            autoComplete="username"
            autoCapitalize="none"
            required
            minLength={3}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <div className="input-icon">
            <input
              type={showPw ? "text" : "password"}
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete={signup ? "new-password" : "current-password"}
              required
              minLength={signup ? 8 : undefined}
            />
            <button type="button" className="icon-btn" onClick={() => setShowPw(s => !s)} aria-label={showPw ? "Hide password" : "Show password"}>
              {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </label>
        {signup && (
          <label className="field">
            <span>Confirm password</span>
            <input type={showPw ? "text" : "password"} value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="new-password" required />
          </label>
        )}

        {error && <div className="alert">{error}</div>}

        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? <span className="spinner sm" /> : signup ? <UserPlus size={18} /> : <LogIn size={18} />}
          {signup ? "Create account" : "Sign in"}
        </button>
        {signup && <p className="hint">At least 8 characters. Keep it safe: there's no email reset.</p>}
      </form>
    </div>
  );
}
