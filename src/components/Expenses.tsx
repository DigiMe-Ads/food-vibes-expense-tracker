import { CheckSquare, Plus, Receipt, Search, Square, Tags, X } from "lucide-react";
import { useMemo, useState } from "react";
import { api, type Category, type Expense, type Kind, type Method } from "../api";
import { fmtDate, fmtSigned, signed, today } from "../util";
import MethodBadge from "./MethodBadge";
import PeriodPicker, { usePeriod } from "./PeriodPicker";
import Summary from "./Summary";
import type { ShowToast } from "./Toast";
import { totalsByMethod, useExpenses } from "./useExpenses";

interface Props {
  version: number;
  categories: Category[];
  onEdit: (e: Expense) => void;
  onAdd: () => void;
  /** Called after a bulk change so the list and totals reload. */
  onChanged: (msg: string) => void;
  toast: ShowToast;
}

const UNCATEGORISED = "__none";

export default function Expenses({ version, categories, onEdit, onAdd, onChanged, toast }: Props) {
  const period = usePeriod();
  const { rows, loading, error } = useExpenses(period.range, version);
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState<Method | "all">("all");
  const [kind, setKind] = useState<Kind | "all">("all");
  const [category, setCategory] = useState("all");
  // Bulk "set category" mode: tick entries, pick a category, apply.
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      r =>
        (kind === "all" || r.kind === kind) &&
        (method === "all" || r.method === method) &&
        (category === "all" || (category === UNCATEGORISED ? !r.category_id : r.category_id === category)) &&
        (!q || [r.description, r.category ?? "", r.added_by].some(v => v.toLowerCase().includes(q))),
    );
  }, [rows, query, method, kind, category]);

  const groups = useMemo(() => {
    const map = new Map<string, Expense[]>();
    for (const r of filtered) map.set(r.spent_on, [...(map.get(r.spent_on) ?? []), r]);
    return [...map.entries()];
  }, [filtered]);

  const selectable = filtered.filter(r => r.can_edit);
  const selectedRows = rows.filter(r => selected.has(r.id));
  // A category belongs to one kind, so only offer categories that fit everything selected.
  const selectedKinds = new Set(selectedRows.map(r => r.kind));
  const targetOptions = categories.filter(c => selectedKinds.size === 1 && selectedKinds.has(c.kind));
  const t = today();

  function toggle(id: string) {
    setSelected(s => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  function stopSelecting() {
    setSelecting(false);
    setSelected(new Set());
    setTarget("");
  }

  async function applyCategory() {
    setBusy(true);
    try {
      const n = await api.setCategory([...selected], target === UNCATEGORISED ? null : target);
      stopSelecting();
      onChanged(`${n} entr${n === 1 ? "y" : "ies"} updated`);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="page">
      <div className="page-head">
        <h1>Transactions</h1>
        <PeriodPicker period={period} />
      </div>

      <Summary totals={totalsByMethod(rows)} />

      <div className="filters glass">
        <div className="search">
          <Search size={18} />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search description, category or person" />
        </div>
        <select
          value={kind}
          onChange={e => {
            setKind(e.target.value as Kind | "all");
            setCategory("all");
          }}
          aria-label="Filter by type"
        >
          <option value="all">All types</option>
          <option value="expense">Expenses</option>
          <option value="income">Income</option>
        </select>
        <select value={category} onChange={e => setCategory(e.target.value)} aria-label="Filter by category">
          <option value="all">All categories</option>
          <option value={UNCATEGORISED}>Uncategorised</option>
          {categories
            .filter(c => kind === "all" || c.kind === kind)
            .map(c => (
              <option key={c.id} value={c.id}>
                {kind === "all" ? `${c.name} (${c.kind})` : c.name}
              </option>
            ))}
        </select>
        <select value={method} onChange={e => setMethod(e.target.value as Method | "all")} aria-label="Filter by payment method">
          <option value="all">All methods</option>
          <option value="cash">Cash</option>
          <option value="card">Card</option>
          <option value="other">Other</option>
        </select>
        {!selecting && (
          <button type="button" className="btn btn-glass" onClick={() => setSelecting(true)} disabled={!selectable.length}>
            <Tags size={17} /> Categorise
          </button>
        )}
      </div>

      {selecting && (
        <div className="bulk-bar glass">
          <div className="bulk-info">
            <strong>{selected.size} selected</strong>
            <button
              type="button"
              className="link-btn"
              onClick={() => setSelected(selected.size === selectable.length ? new Set() : new Set(selectable.map(r => r.id)))}
            >
              {selected.size === selectable.length ? "Clear" : `Select all ${selectable.length}`}
            </button>
          </div>
          {selectedKinds.size > 1 ? (
            <span className="muted small">Select only expenses or only income to set a category.</span>
          ) : (
            <select value={target} onChange={e => setTarget(e.target.value)} aria-label="Category to apply" disabled={!selected.size}>
              <option value="">Choose category…</option>
              <option value={UNCATEGORISED}>Uncategorised</option>
              {targetOptions.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          <div className="bulk-actions">
            <button type="button" className="btn btn-primary" onClick={applyCategory} disabled={busy || !selected.size || !target || selectedKinds.size > 1}>
              {busy && <span className="spinner sm" />} Apply
            </button>
            <button type="button" className="icon-btn" onClick={stopSelecting} aria-label="Stop selecting">
              <X size={20} />
            </button>
          </div>
        </div>
      )}

      {error && <div className="alert">{error}</div>}

      {loading ? (
        <div className="list-loading">
          <div className="spinner" />
        </div>
      ) : groups.length === 0 ? (
        <div className="empty glass">
          <Receipt size={40} />
          <h3>{rows.length ? "No matches" : "Nothing in this period"}</h3>
          <p className="muted">{rows.length ? "Try a different search or filter." : "Add your first expense or income to get started."}</p>
          {!rows.length && (
            <button type="button" className="btn btn-primary" onClick={onAdd}>
              <Plus size={18} /> Add entry
            </button>
          )}
        </div>
      ) : (
        <div className="day-groups">
          {groups.map(([day, items]) => (
            <div key={day} className="day glass">
              <div className="day-head">
                <span>{day === t ? "Today" : fmtDate(day, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
                <span className="day-total">{fmtSigned(items.reduce((s, r) => s + signed(r), 0))}</span>
              </div>
              {items.map(r => {
                const pickable = selecting && r.can_edit;
                return (
                  <button
                    type="button"
                    key={r.id}
                    className={`expense-row ${r.can_edit ? "" : "locked"} ${selected.has(r.id) ? "picked" : ""}`}
                    onClick={() => (selecting ? pickable && toggle(r.id) : onEdit(r))}
                    aria-pressed={selecting ? selected.has(r.id) : undefined}
                  >
                    {selecting && (
                      <span className={`check ${pickable ? "" : "off"}`}>{selected.has(r.id) ? <CheckSquare size={20} /> : <Square size={20} />}</span>
                    )}
                    <div className="expense-main">
                      <span className="expense-desc">{r.description}</span>
                      <span className="expense-meta">
                        <MethodBadge method={r.method} />
                        <span className={`tag ${r.category ? "" : "none"}`}>{r.category ?? "Uncategorised"}</span>
                        <span className="tag by">{r.mine ? "You" : r.added_by}</span>
                      </span>
                    </div>
                    <span className={`expense-amount k-${r.kind}`}>{fmtSigned(signed(r))}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
