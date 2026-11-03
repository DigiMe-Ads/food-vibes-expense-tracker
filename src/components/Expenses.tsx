import { Plus, Receipt, Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { Expense, Method } from "../api";
import { fmtDate, fmtMoney, today } from "../util";
import MethodBadge from "./MethodBadge";
import PeriodPicker, { usePeriod } from "./PeriodPicker";
import Summary from "./Summary";
import { totalsByMethod, useExpenses } from "./useExpenses";

interface Props {
  version: number;
  onEdit: (e: Expense) => void;
  onAdd: () => void;
}

export default function Expenses({ version, onEdit, onAdd }: Props) {
  const period = usePeriod();
  const { rows, loading, error } = useExpenses(period.range, version);
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState<Method | "all">("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      r =>
        (method === "all" || r.method === method) &&
        (!q || r.description.toLowerCase().includes(q) || (r.category ?? "").toLowerCase().includes(q)),
    );
  }, [rows, query, method]);

  const groups = useMemo(() => {
    const map = new Map<string, Expense[]>();
    for (const r of filtered) map.set(r.spent_on, [...(map.get(r.spent_on) ?? []), r]);
    return [...map.entries()];
  }, [filtered]);

  const t = today();

  return (
    <section className="page">
      <div className="page-head">
        <h1>Expenses</h1>
        <PeriodPicker period={period} />
      </div>

      <Summary totals={totalsByMethod(rows)} count={rows.length} />

      <div className="filters glass">
        <div className="search">
          <Search size={18} />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search description or category" />
        </div>
        <select value={method} onChange={e => setMethod(e.target.value as Method | "all")} aria-label="Filter by payment method">
          <option value="all">All methods</option>
          <option value="cash">Cash</option>
          <option value="card">Card</option>
          <option value="other">Other</option>
        </select>
      </div>

      {error && <div className="alert">{error}</div>}

      {loading ? (
        <div className="list-loading">
          <div className="spinner" />
        </div>
      ) : groups.length === 0 ? (
        <div className="empty glass">
          <Receipt size={40} />
          <h3>{rows.length ? "No matches" : "No expenses in this period"}</h3>
          <p className="muted">{rows.length ? "Try a different search or filter." : "Add your first expense to get started."}</p>
          {!rows.length && (
            <button type="button" className="btn btn-primary" onClick={onAdd}>
              <Plus size={18} /> Add expense
            </button>
          )}
        </div>
      ) : (
        <div className="day-groups">
          {groups.map(([day, items]) => (
            <div key={day} className="day glass">
              <div className="day-head">
                <span>{day === t ? "Today" : fmtDate(day, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
                <span className="day-total">{fmtMoney(items.reduce((s, r) => s + r.amount, 0))}</span>
              </div>
              {items.map(r => (
                <button type="button" key={r.id} className="expense-row" onClick={() => onEdit(r)}>
                  <div className="expense-main">
                    <span className="expense-desc">{r.description}</span>
                    <span className="expense-meta">
                      <MethodBadge method={r.method} />
                      {r.category && <span className="tag">{r.category}</span>}
                    </span>
                  </div>
                  <span className="expense-amount">{fmtMoney(r.amount)}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
