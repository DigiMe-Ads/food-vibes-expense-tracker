import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { api, type Category, type Kind } from "../api";
import { fmtMoney } from "../util";
import type { ShowToast } from "./Toast";

interface Props {
  categories: Category[];
  onChanged: () => void;
  toast: ShowToast;
}

export default function AdminCategories({ categories, onChanged, toast }: Props) {
  return (
    <>
      <p className="muted small">
        Everyone picks from these lists when adding an entry. Totals are all-time; use Reports for a period. To sort older entries, use{" "}
        <strong>Categorise</strong> on the Transactions page.
      </p>
      <div className="grid-2">
        <CategoryList kind="expense" title="Expense categories" categories={categories} onChanged={onChanged} toast={toast} />
        <CategoryList kind="income" title="Income categories" categories={categories} onChanged={onChanged} toast={toast} />
      </div>
    </>
  );
}

function CategoryList({ kind, title, categories, onChanged, toast }: Props & { kind: Kind; title: string }) {
  const list = categories.filter(c => c.kind === kind);
  const [name, setName] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>, msg: string) {
    setBusy(true);
    try {
      await action();
      onChanged();
      toast(msg);
      return true;
    } catch (err) {
      toast((err as Error).message, "error");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (await run(() => api.saveCategory({ kind, name }), "Category added")) setName("");
  }

  async function rename(c: Category) {
    if (await run(() => api.saveCategory({ id: c.id, kind, name: editName }), "Category renamed")) setEditId(null);
  }

  function remove(c: Category) {
    const note = c.entries ? ` Its ${c.entries} entr${c.entries === 1 ? "y" : "ies"} will become uncategorised (nothing is deleted).` : "";
    if (confirm(`Delete the category "${c.name}"?${note}`)) run(() => api.deleteCategory(c.id), "Category deleted");
  }

  return (
    <div className={`card glass k-${kind}`}>
      <h3>{title}</h3>
      <form className="inline-form" onSubmit={add}>
        <input value={name} onChange={e => setName(e.target.value)} placeholder={kind === "income" ? "e.g. Dinner sales" : "e.g. Groceries"} maxLength={60} required />
        <button type="submit" className="btn btn-primary" disabled={busy}>
          <Plus size={17} /> Add
        </button>
      </form>
      {list.length === 0 ? (
        <p className="muted">No {kind} categories yet.</p>
      ) : (
        <ul className="admin-list">
          {list.map(c => (
            <li key={c.id}>
              {editId === c.id ? (
                <form
                  className="inline-form grow"
                  onSubmit={e => {
                    e.preventDefault();
                    rename(c);
                  }}
                >
                  <input value={editName} onChange={e => setEditName(e.target.value)} maxLength={60} required autoFocus />
                  <button type="submit" className="icon-btn" aria-label="Save name" disabled={busy}>
                    <Check size={18} />
                  </button>
                  <button type="button" className="icon-btn" aria-label="Cancel" onClick={() => setEditId(null)}>
                    <X size={18} />
                  </button>
                </form>
              ) : (
                <>
                  <div className="grow">
                    <strong>{c.name}</strong>
                    <div className="muted small">
                      {c.entries} entr{c.entries === 1 ? "y" : "ies"} · <span className={`k-${kind}`}>{fmtMoney(c.total)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Rename ${c.name}`}
                    onClick={() => {
                      setEditId(c.id);
                      setEditName(c.name);
                    }}
                  >
                    <Pencil size={17} />
                  </button>
                  <button type="button" className="icon-btn danger" aria-label={`Delete ${c.name}`} onClick={() => remove(c)} disabled={busy}>
                    <Trash2 size={17} />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
