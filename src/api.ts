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

export type Role = "admin" | "staff";

export interface User {
  id: string;
  username: string;
  display_name: string;
  role: Role;
  /** Set for new accounts and after an admin reset: the app asks for a new password first. */
  must_change_password: boolean;
}

export interface Expense {
  id: string;
  kind: Kind;
  amount: number;
  method: Method;
  description: string;
  category_id: string | null;
  /** Category name (null = uncategorised). */
  category: string | null;
  spent_on: string;
  created_at: string;
  /** Display name of whoever added it; everyone shares one ledger. */
  added_by: string;
  /** Added by the signed-in user. */
  mine: boolean;
  /** Authors can edit their own entries; admins can edit every entry. */
  can_edit: boolean;
}

export interface ExpenseInput {
  id?: string;
  kind: Kind;
  amount: number;
  method: Method;
  description: string;
  category_id: string | null;
  spent_on: string;
}

/** Admin-managed category, with all-time totals. */
export interface Category {
  id: string;
  kind: Kind;
  name: string;
  entries: number;
  total: number;
}

export interface Account {
  id: string;
  username: string;
  display_name: string;
  role: Role;
  disabled: boolean;
  must_change_password: boolean;
  created_at: string;
  entries: number;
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
    rpc<void>("save_expense", {
      p_token: token(),
      p_id: e.id ?? null,
      p_kind: e.kind,
      p_amount: e.amount,
      p_method: e.method,
      p_description: e.description,
      p_category_id: e.category_id,
      p_spent_on: e.spent_on,
    }),
  deleteExpense: (id: string) => rpc<void>("delete_expense", { p_token: token(), p_id: id }),
  /** Put several entries into one category (null = uncategorised). Returns how many changed. */
  setCategory: (ids: string[], categoryId: string | null) =>
    rpc<number>("set_category", { p_token: token(), p_ids: ids, p_category_id: categoryId }),

  async listCategories() {
    const rows = await rpc<Category[]>("list_categories", { p_token: token() });
    return rows.map(c => ({ ...c, total: Number(c.total) }));
  },
  saveCategory: (c: { id?: string; kind: Kind; name: string }) =>
    rpc<void>("admin_save_category", { p_token: token(), p_id: c.id ?? null, p_kind: c.kind, p_name: c.name }),
  deleteCategory: (id: string) => rpc<void>("admin_delete_category", { p_token: token(), p_id: id }),

  listUsers: () => rpc<Account[]>("admin_list_users", { p_token: token() }),
  createUser: (u: { username: string; display_name: string; password: string; role: Role }) =>
    rpc<User>("admin_create_user", {
      p_token: token(),
      p_username: u.username,
      p_display_name: u.display_name,
      p_password: u.password,
      p_role: u.role,
    }),
  resetPassword: (userId: string, password: string) =>
    rpc<void>("admin_reset_password", { p_token: token(), p_user: userId, p_password: password }),
  updateUser: (userId: string, u: { display_name?: string; role?: Role; disabled?: boolean }) =>
    rpc<void>("admin_update_user", {
      p_token: token(),
      p_user: userId,
      p_display_name: u.display_name ?? null,
      p_role: u.role ?? null,
      p_disabled: u.disabled ?? null,
    }),
};
