import { KeyRound, ShieldCheck, UserPlus } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { type Account, api, type Role, type User } from "../api";
import { fmtDate } from "../util";
import type { ShowToast } from "./Toast";

export default function AdminUsers({ me, toast }: { me: User; toast: ShowToast }) {
  const [users, setUsers] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ username: "", display_name: "", password: "", role: "staff" as Role });

  const load = useCallback(() => {
    api
      .listUsers()
      .then(setUsers)
      .catch(e => toast((e as Error).message, "error"))
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(load, [load]);

  async function run(action: () => Promise<unknown>, msg: string) {
    setBusy(true);
    try {
      await action();
      toast(msg);
      load();
      return true;
    } catch (err) {
      toast((err as Error).message, "error");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    if (await run(() => api.createUser(form), `Account created for ${form.display_name || form.username}`)) {
      setForm({ username: "", display_name: "", password: "", role: "staff" });
    }
  }

  function resetPassword(u: Account) {
    const pw = prompt(`New temporary password for ${u.display_name} (at least 8 characters). They'll choose their own when they next sign in.`);
    if (pw) run(() => api.resetPassword(u.id, pw), `Password reset for ${u.display_name}`);
  }

  return (
    <div className="grid-2">
      <form className="card glass" onSubmit={create}>
        <h3>
          <UserPlus size={18} /> Create an account
        </h3>
        <p className="muted small">Give them the username and temporary password. They'll be asked to pick their own password on first sign-in.</p>
        <label className="field">
          <span>Name</span>
          <input value={form.display_name} onChange={e => setForm({ ...form, display_name: e.target.value })} placeholder="e.g. Nimal Perera" required />
        </label>
        <div className="row-2">
          <label className="field">
            <span>Username</span>
            <input
              value={form.username}
              onChange={e => setForm({ ...form, username: e.target.value.toLowerCase().replace(/\s/g, "") })}
              placeholder="e.g. nimal"
              autoCapitalize="none"
              autoComplete="off"
              minLength={3}
              required
            />
          </label>
          <label className="field">
            <span>Role</span>
            <select value={form.role} onChange={e => setForm({ ...form, role: e.target.value as Role })}>
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
          </label>
        </div>
        <label className="field">
          <span>Temporary password</span>
          <input
            value={form.password}
            onChange={e => setForm({ ...form, password: e.target.value })}
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy && <span className="spinner sm" />} Create account
        </button>
      </form>

      <div className="card glass">
        <h3>Accounts</h3>
        {loading ? (
          <div className="spinner" />
        ) : (
          <ul className="admin-list">
            {users.map(u => (
              <li key={u.id} className={u.disabled ? "disabled" : ""}>
                <div className="grow">
                  <strong>{u.display_name}</strong>
                  {u.role === "admin" && <span className="tag by role-tag">Admin</span>}
                  {u.disabled && <span className="tag none role-tag">Disabled</span>}
                  <div className="muted small">
                    @{u.username} · {u.entries} entr{u.entries === 1 ? "y" : "ies"} · since {fmtDate(u.created_at.slice(0, 10))}
                    {u.must_change_password && " · temporary password"}
                  </div>
                </div>
                <div className="admin-actions">
                  <button type="button" className="icon-btn" title="Reset password" aria-label={`Reset password for ${u.display_name}`} onClick={() => resetPassword(u)} disabled={busy}>
                    <KeyRound size={17} />
                  </button>
                  {u.id !== me.id && (
                    <>
                      <button
                        type="button"
                        className={`icon-btn ${u.role === "admin" ? "on" : ""}`}
                        title={u.role === "admin" ? "Remove admin" : "Make admin"}
                        aria-label={u.role === "admin" ? `Remove admin from ${u.display_name}` : `Make ${u.display_name} an admin`}
                        disabled={busy}
                        onClick={() => {
                          const role: Role = u.role === "admin" ? "staff" : "admin";
                          if (confirm(role === "admin" ? `Make ${u.display_name} an admin? They can edit every entry and manage accounts.` : `Remove admin from ${u.display_name}?`))
                            run(() => api.updateUser(u.id, { role }), "Role updated");
                        }}
                      >
                        <ShieldCheck size={17} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-glass btn-sm"
                        disabled={busy}
                        onClick={() => {
                          if (u.disabled || confirm(`Disable ${u.display_name}? They're signed out and can't sign in. Their entries stay.`))
                            run(() => api.updateUser(u.id, { disabled: !u.disabled }), u.disabled ? "Account enabled" : "Account disabled");
                        }}
                      >
                        {u.disabled ? "Enable" : "Disable"}
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
