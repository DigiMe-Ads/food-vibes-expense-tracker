import { Download, Printer } from "lucide-react";
import { useMemo } from "react";
import type { Expense, Kind, Method } from "../api";
import { daysBetween, downloadCsv, fmtDate, fmtMoney, fmtNum, fmtNumSigned, isoDate, today } from "../util";
import { METHOD_LABEL } from "./MethodBadge";
import PeriodPicker, { usePeriod } from "./PeriodPicker";
import Summary from "./Summary";
import { totalsByMethod, useExpenses } from "./useExpenses";

const METHODS: Method[] = ["cash", "card", "other"];

interface Bucket {
  key: string;
  label: string;
  income: number;
  expense: number;
}

/** Daily buckets for ranges up to ~2 months, monthly beyond that. */
function buildBuckets(rows: Expense[], from: string, to: string): Bucket[] {
  const monthly = daysBetween(from, to) > 62;
  const buckets = new Map<string, Bucket>();
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  for (const d = new Date(start); d <= end; monthly ? d.setMonth(d.getMonth() + 1, 1) : d.setDate(d.getDate() + 1)) {
    const key = monthly ? isoDate(d).slice(0, 7) : isoDate(d);
    const label = monthly ? d.toLocaleDateString("en-GB", { month: "short" }) : String(d.getDate());
    buckets.set(key, { key, label, income: 0, expense: 0 });
  }
  for (const r of rows) {
    const b = buckets.get(monthly ? r.spent_on.slice(0, 7) : r.spent_on);
    if (b) b[r.kind] += r.amount;
  }
  return [...buckets.values()];
}

function byCategory(rows: Expense[], kind: Kind) {
  const map = new Map<string, { total: number; count: number }>();
  for (const r of rows) {
    if (r.kind !== kind) continue;
    const k = r.category || "Uncategorised";
    const v = map.get(k) ?? { total: 0, count: 0 };
    v.total += r.amount;
    v.count += 1;
    map.set(k, v);
  }
  return [...map.entries()].sort((a, b) => b[1].total - a[1].total);
}

function largest(rows: Expense[], kind: Kind) {
  return rows.reduce<Expense | null>((best, r) => (r.kind === kind && (!best || r.amount > best.amount) ? r : best), null);
}

export default function Reports({ version }: { version: number }) {
  const period = usePeriod();
  const { from, to } = period.range;
  const { rows, loading, error } = useExpenses(period.range, version);
  const totals = totalsByMethod(rows);
  const { income, expense } = totals;
  const days = daysBetween(from, to);
  // For the averages, don't count days that haven't happened yet (e.g. rest of this month)
  const elapsed = Math.max(1, daysBetween(from, to < today() ? to : today()));

  const buckets = useMemo(() => buildBuckets(rows, from, to), [rows, from, to]);
  const max = Math.max(1, ...buckets.map(b => Math.max(b.income, b.expense)));
  const expenseCats = useMemo(() => byCategory(rows, "expense"), [rows]);
  const incomeCats = useMemo(() => byCategory(rows, "income"), [rows]);
  const byPerson = useMemo(() => {
    const map = new Map<string, { income: number; expense: number; count: number }>();
    for (const r of rows) {
      const v = map.get(r.added_by) ?? { income: 0, expense: 0, count: 0 };
      v[r.kind] += r.amount;
      v.count += 1;
      map.set(r.added_by, v);
    }
    return [...map.entries()].sort((a, b) => b[1].count - a[1].count);
  }, [rows]);
  const bigExpense = largest(rows, "expense");
  const bigIncome = largest(rows, "income");

  function exportCsv() {
    downloadCsv(`food-vibes-transactions_${from}_to_${to}.csv`, [
      ["Date", "Type", "Description", "Category", "Payment method", "Added by", "Amount (LKR)"],
      ...[...rows]
        .reverse()
        .map(r => [r.spent_on, r.kind === "income" ? "Income" : "Expense", r.description, r.category ?? "", METHOD_LABEL[r.method], r.added_by, r.amount.toFixed(2)]),
      [],
      ["", "", "", "", "", "Total income", income.all.toFixed(2)],
      ["", "", "", "", "", "Total expenses", expense.all.toFixed(2)],
      ["", "", "", "", "", "Balance", (income.all - expense.all).toFixed(2)],
      [],
      ...METHODS.map(m => ["", "", "", "", "", `${METHOD_LABEL[m]} balance`, (income[m] - expense[m]).toFixed(2)]),
    ]);
  }

  return (
    <section className="page report">
      <div className="page-head">
        <h1>Reports</h1>
        <PeriodPicker period={period} />
      </div>

      <div className="print-only print-title">
        <img src="/logo.png" alt="" />
        <h2>
          Income &amp; expense report: {fmtDate(from)} – {fmtDate(to)}
        </h2>
      </div>

      {error && <div className="alert">{error}</div>}
      {loading ? (
        <div className="list-loading">
          <div className="spinner" />
        </div>
      ) : (
        <>
          <Summary totals={totals} />

          <div className="report-actions no-print">
            <button type="button" className="btn btn-glass" onClick={exportCsv} disabled={!rows.length}>
              <Download size={18} /> Export CSV
            </button>
            <button type="button" className="btn btn-glass" onClick={() => window.print()}>
              <Printer size={18} /> Print / Save PDF
            </button>
          </div>

          <div className="card glass">
            <div className="card-head">
              <h3>{days > 62 ? "Monthly" : "Daily"} income vs expenses</h3>
              <div className="legend">
                <span className="k-income">
                  <i /> Income
                </span>
                <span className="k-expense">
                  <i /> Expenses
                </span>
              </div>
            </div>
            <div className="chart" role="img" aria-label="Income and expenses over time">
              {buckets.map(b => (
                <div key={b.key} className="bar-col" title={`${b.key} · In ${fmtMoney(b.income)} · Out ${fmtMoney(b.expense)}`}>
                  <div className="bar-pair">
                    <div className="bar k-income" style={{ height: `${(b.income / max) * 100}%` }} />
                    <div className="bar k-expense" style={{ height: `${(b.expense / max) * 100}%` }} />
                  </div>
                  <span className="bar-label">{b.label}</span>
                </div>
              ))}
            </div>
            <div className="chart-foot muted">
              Average per day: income {fmtMoney(income.all / elapsed)} · expenses {fmtMoney(expense.all / elapsed)}
            </div>
          </div>

          <div className="card glass">
            <h3>
              By payment method <span className="muted small">(LKR)</span>
            </h3>
            <table className="table">
              <thead>
                <tr>
                  <th>Method</th>
                  <th className="num">Income</th>
                  <th className="num">Expenses</th>
                  <th className="num">Balance</th>
                </tr>
              </thead>
              <tbody>
                {METHODS.map(m => (
                  <tr key={m}>
                    <td>
                      <span className={`dot m-${m}`} /> {METHOD_LABEL[m]}
                    </td>
                    <td className="num k-income">{fmtNum(income[m])}</td>
                    <td className="num k-expense">{fmtNum(expense[m])}</td>
                    <td className="num">{fmtNumSigned(income[m] - expense[m])}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td className="num k-income">{fmtNum(income.all)}</td>
                  <td className="num k-expense">{fmtNum(expense.all)}</td>
                  <td className="num">{fmtNumSigned(income.all - expense.all)}</td>
                </tr>
              </tfoot>
            </table>
            {(bigExpense || bigIncome) && (
              <div className="muted small stack">
                {bigIncome && (
                  <span>
                    Largest income: <strong>{fmtMoney(bigIncome.amount)}</strong> – {bigIncome.description} ({fmtDate(bigIncome.spent_on)})
                  </span>
                )}
                {bigExpense && (
                  <span>
                    Largest expense: <strong>{fmtMoney(bigExpense.amount)}</strong> – {bigExpense.description} ({fmtDate(bigExpense.spent_on)})
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="grid-2">
            <CategoryCard title="Expenses by category" kind="expense" cats={expenseCats} total={expense.all} />
            <CategoryCard title="Income by category" kind="income" cats={incomeCats} total={income.all} />
          </div>

          <div className="card glass">
            <h3>
              By person <span className="muted small">(LKR)</span>
            </h3>
            {byPerson.length === 0 ? (
              <p className="muted">Nothing in this period.</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Added by</th>
                    <th className="num">Entries</th>
                    <th className="num">Income</th>
                    <th className="num">Expenses</th>
                  </tr>
                </thead>
                <tbody>
                  {byPerson.map(([name, v]) => (
                    <tr key={name}>
                      <td>{name}</td>
                      <td className="num">{v.count}</td>
                      <td className="num k-income">{fmtNum(v.income)}</td>
                      <td className="num k-expense">{fmtNum(v.expense)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function CategoryCard(props: { title: string; kind: Kind; cats: [string, { total: number; count: number }][]; total: number }) {
  return (
    <div className={`card glass k-${props.kind}`}>
      <h3>{props.title}</h3>
      {props.cats.length === 0 ? (
        <p className="muted">Nothing in this period.</p>
      ) : (
        <ul className="cat-list">
          {props.cats.map(([name, v]) => (
            <li key={name}>
              <div className="cat-row">
                <span>{name}</span>
                <span>
                  {fmtMoney(v.total)} <span className="muted small">({v.count})</span>
                </span>
              </div>
              <div className="meter">
                <i style={{ width: `${(v.total / props.total) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
