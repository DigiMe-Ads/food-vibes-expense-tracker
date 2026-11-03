import { ArrowDownLeft, ArrowUpRight, Trash2, X } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { api, type Expense, type Kind, METHODS, type Method } from "../api";
import { today } from "../util";
import { METHOD_ICON } from "./MethodBadge";

interface Props {
  expense: Expense | null;
  /** Kind to start a new entry with; ignored when editing. */
  initialKind?: Kind;
  onClose: () => void;
  onSaved: (msg: string) => void;
}

export default function ExpenseForm({ expense, initialKind = "expense", onClose, onSaved }: Props) {
  const [kind, setKind] = useState<Kind>(expense?.kind ?? initialKind);
  const [amount, setAmount] = useState(expense ? String(expense.amount) : "");
  const [method, setMethod] = useState<Method>(expense?.method ?? "cash");
  const [description, setDescription] = useState(expense?.description ?? "");
  const [category, setCategory] = useState(expense?.category ?? "");
  const [spentOn, setSpentOn] = useState(expense?.spent_on ?? today());
  const [categories, setCategories] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const income = kind === "income";
  const noun = income ? "income" : "expense";

  useEffect(() => {
    api.listCategories(kind).then(setCategories).catch(() => {});
  }, [kind]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = Number(amount);
    if (!(value > 0)) {
      setError("Enter an amount greater than zero.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.saveExpense({ id: expense?.id, kind, amount: value, method, description, category, spent_on: spentOn });
      onSaved(expense ? "Entry updated" : income ? "Income added" : "Expense added");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function remove() {
    if (!expense || !confirm(`Delete this ${noun}?`)) return;
    setBusy(true);
    try {
      await api.deleteExpense(expense.id);
      onSaved("Entry deleted");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="sheet-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <form className={`sheet glass k-${kind}`} onSubmit={submit}>
        <div className="sheet-head">
          <h2>{expense ? `Edit ${noun}` : `Add ${noun}`}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="segmented kind-toggle" role="tablist">
          <button type="button" className={!income ? "active k-expense" : ""} onClick={() => setKind("expense")} aria-pressed={!income}>
            <ArrowUpRight size={17} /> Expense
          </button>
          <button type="button" className={income ? "active k-income" : ""} onClick={() => setKind("income")} aria-pressed={income}>
            <ArrowDownLeft size={17} /> Income
          </button>
        </div>

        <label className="field amount-field">
          <span>Amount (LKR)</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            placeholder="0.00"
            autoFocus={!expense}
            required
          />
        </label>

        <div className="field">
          <span>{income ? "Received as" : "Paid by"}</span>
          <div className="method-picker">
            {METHODS.map(m => {
              const Icon = METHOD_ICON[m.value];
              return (
                <button
                  type="button"
                  key={m.value}
                  className={`method-opt m-${m.value} ${method === m.value ? "active" : ""}`}
                  onClick={() => setMethod(m.value)}
                  aria-pressed={method === m.value}
                >
                  <Icon size={20} />
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        <label className="field">
          <span>Description</span>
          <input
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder={income ? "Where did it come from?" : "What was it for?"}
            maxLength={200}
            required
          />
        </label>

        <div className="row-2">
          <label className="field">
            <span>Category (optional)</span>
            <input
              value={category}
              onChange={e => setCategory(e.target.value)}
              list="fv-categories"
              placeholder={income ? "e.g. Sales" : "e.g. Groceries"}
              maxLength={60}
            />
            <datalist id="fv-categories">
              {categories.map(c => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <label className="field">
            <span>Date</span>
            <input type="date" value={spentOn} onChange={e => setSpentOn(e.target.value)} max={today()} required />
          </label>
        </div>

        {error && <div className="alert">{error}</div>}

        <div className="sheet-actions">
          {expense && (
            <button type="button" className="btn btn-danger" onClick={remove} disabled={busy}>
              <Trash2 size={18} /> Delete
            </button>
          )}
          <button type="submit" className="btn btn-primary grow" disabled={busy}>
            {busy && <span className="spinner sm" />}
            {expense ? "Save changes" : `Add ${noun}`}
          </button>
        </div>
      </form>
    </div>
  );
}
