import { createClient } from "@supabase/supabase-js";

// Same Supabase project as Food Vibes Finance, but this app only talks to the expense_tracker
// schema and never uses Supabase Auth: logins are expense_tracker.users, and every call passes
// our own session token to a database function.
const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
  db: { schema: "expense_tracker" },
  auth: { persistSession: false, autoRefreshToken: false },
});

export type Method = "cash" | "card" | "other";
export const METHODS: { value: Method; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "other", label: "Other" },
];

/** An entry is money going out (expense) or coming in (income). */
export type Kind = "expense" | "income";

export interface User {
  id: string;
  username: string;
  display_name: string;
}

export interface Expense {
  id: string;
  kind: Kind;
  amount: number;
  method: Method;
  description: string;
  category: string | null;
  spent_on: string;
  created_at: string;
  /** Display name of whoever added it; everyone shares one ledger. */
  added_by: string;
  /** Only the author can edit or delete an entry. */
  mine: boolean;
}

export interface ExpenseInput {
  id?: string;
  kind: Kind;
  amount: number;
  method: Method;
  description: string;
  category: string;
  spent_on: string;
}

const TOKEN_KEY = "fv-expense-token";

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // storage blocked: the session just won't survive a reload
  }
}

/** Fired when the server says the session is gone, so the app can drop back to the login screen. */
export const SESSION_EXPIRED = "fv-session-expired";

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    if (error.code === "28000") {
      setToken(null);
      window.dispatchEvent(new Event(SESSION_EXPIRED));
    }
    throw new Error(error.message);
  }
  return data as T;
}

function token(): string {
  const t = getToken();
  if (!t) throw new Error("Please sign in again.");
  return t;
}

type AuthResult = { token?: string; user?: User; error?: string };

function finishAuth(res: AuthResult): User {
  if (res.error || !res.token || !res.user) throw new Error(res.error ?? "Sign in failed.");
  setToken(res.token);
  return res.user;
}

export const api = {
  async signUp(username: string, password: string, displayName: string) {
    return finishAuth(await rpc<AuthResult>("sign_up", { p_username: username, p_password: password, p_display_name: displayName }));
  },
  async signIn(username: string, password: string) {
    return finishAuth(await rpc<AuthResult>("sign_in", { p_username: username, p_password: password }));
  },
  async signOut() {
    const t = getToken();
    setToken(null);
    if (t) await rpc("sign_out", { p_token: t }).catch(() => {});
  },
  me: () => rpc<User>("me", { p_token: token() }),
  changePassword: (oldPassword: string, newPassword: string) =>
    rpc<void>("change_password", { p_token: token(), p_old: oldPassword, p_new: newPassword }),

  async listExpenses(from: string, to: string) {
    const rows = await rpc<Expense[]>("list_expenses", { p_token: token(), p_from: from, p_to: to });
    return rows.map(r => ({ ...r, amount: Number(r.amount) }));
  },
  saveExpense: (e: ExpenseInput) =>
    rpc<Expense>("save_expense", {
      p_token: token(),
      p_id: e.id ?? null,
      p_kind: e.kind,
      p_amount: e.amount,
      p_method: e.method,
      p_description: e.description,
      p_category: e.category,
      p_spent_on: e.spent_on,
    }),
  deleteExpense: (id: string) => rpc<void>("delete_expense", { p_token: token(), p_id: id }),
  listCategories: (kind: Kind) => rpc<string[]>("list_categories", { p_token: token(), p_kind: kind }),
};
