import { Download, Printer } from "lucide-react";
import { useMemo } from "react";
import type { Expense, Method } from "../api";
import { daysBetween, downloadCsv, fmtDate, fmtMoney, isoDate, today } from "../util";
import { METHOD_LABEL } from "./MethodBadge";
import PeriodPicker, { usePeriod } from "./PeriodPicker";
import Summary from "./Summary";
import { totalsByMethod, useExpenses } from "./useExpenses";

const METHODS: Method[] = ["cash", "card", "other"];

interface Bucket {
  key: string;
  label: string;
  values: Record<Method, number>;
  total: number;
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
    buckets.set(key, { key, label, values: { cash: 0, card: 0, other: 0 }, total: 0 });
  }
  for (const r of rows) {
    const b = buckets.get(monthly ? r.spent_on.slice(0, 7) : r.spent_on);
    if (!b) continue;
    b.values[r.method] += r.amount;
    b.total += r.amount;
  }
  return [...buckets.values()];
}

export default function Reports({ version }: { version: number }) {
  const period = usePeriod();
  const { from, to } = period.range;
  const { rows, loading, error } = useExpenses(period.range, version);
  const totals = totalsByMethod(rows);
  const days = daysBetween(from, to);
  // For the average, don't count days that haven't happened yet (e.g. rest of this month)
  const elapsed = Math.max(1, daysBetween(from, to < today() ? to : today()));

  const buckets = useMemo(() => buildBuckets(rows, from, to), [rows, from, to]);
  const max = Math.max(1, ...buckets.map(b => b.total));

  const byMethod = METHODS.map(m => {
    const list = rows.filter(r => r.method === m);
    return { m, count: list.length, total: totals[m], avg: list.length ? totals[m] / list.length : 0 };
  });

  const byCategory = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    for (const r of rows) {
      const k = r.category || "Uncategorised";
      const v = map.get(k) ?? { total: 0, count: 0 };
      v.total += r.amount;
      v.count += 1;
      map.set(k, v);
    }
    return [...map.entries()].sort((a, b) => b[1].total - a[1].total);
  }, [rows]);

  const largest = rows.reduce<Expense | null>((best, r) => (!best || r.amount > best.amount ? r : best), null);

  function exportCsv() {
    downloadCsv(`food-vibes-expenses_${from}_to_${to}.csv`, [
      ["Date", "Description", "Category", "Payment method", "Amount (LKR)"],
      ...[...rows].reverse().map(r => [r.spent_on, r.description, r.category ?? "", METHOD_LABEL[r.method], r.amount.toFixed(2)]),
      [],
      ["", "", "", "Cash total", totals.cash.toFixed(2)],
      ["", "", "", "Card total", totals.card.toFixed(2)],
      ["", "", "", "Other total", totals.other.toFixed(2)],
      ["", "", "", "Grand total", totals.all.toFixed(2)],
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
          Expense report: {fmtDate(from)} – {fmtDate(to)}
        </h2>
      </div>

      {error && <div className="alert">{error}</div>}
      {loading ? (
        <div className="list-loading">
          <div className="spinner" />
        </div>
      ) : (
        <>
          <Summary totals={totals} count={rows.length} />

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
              <h3>{days > 62 ? "Monthly spending" : "Daily spending"}</h3>
              <div className="legend">
                {METHODS.map(m => (
                  <span key={m} className={`m-${m}`}>
                    <i /> {METHOD_LABEL[m]}
                  </span>
                ))}
              </div>
            </div>
            <div className="chart" role="img" aria-label="Spending over time, stacked by payment method">
              {buckets.map(b => (
                <div key={b.key} className="bar-col" title={`${b.key}: ${fmtMoney(b.total)}`}>
                  <div className="bar" style={{ height: `${(b.total / max) * 100}%` }}>
                    {METHODS.map(m =>
                      b.values[m] ? <i key={m} className={`m-${m}`} style={{ flexGrow: b.values[m] }} /> : null,
                    )}
                  </div>
                  <span className="bar-label">{b.label}</span>
                </div>
              ))}
            </div>
            <div className="chart-foot muted">
              Peak: {fmtMoney(Math.max(0, ...buckets.map(b => b.total)))} · Average per day: {fmtMoney(totals.all / elapsed)}
            </div>
          </div>

          <div className="grid-2">
            <div className="card glass">
              <h3>By payment method</h3>
              <table className="table">
                <thead>
                  <tr>
                    <th>Method</th>
                    <th className="num">Count</th>
                    <th className="num hide-sm">Average</th>
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {byMethod.map(r => (
                    <tr key={r.m}>
                      <td>
                        <span className={`dot m-${r.m}`} /> {METHOD_LABEL[r.m]}
                      </td>
                      <td className="num">{r.count}</td>
                      <td className="num hide-sm">{fmtMoney(r.avg)}</td>
                      <td className="num">{fmtMoney(r.total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>Total</td>
                    <td className="num">{rows.length}</td>
                    <td className="num hide-sm">{fmtMoney(rows.length ? totals.all / rows.length : 0)}</td>
                    <td className="num">{fmtMoney(totals.all)}</td>
                  </tr>
                </tfoot>
              </table>
              {largest && (
                <p className="muted small">
                  Largest expense: <strong>{fmtMoney(largest.amount)}</strong> – {largest.description} ({fmtDate(largest.spent_on)})
                </p>
              )}
            </div>

            <div className="card glass">
              <h3>By category</h3>
              {byCategory.length === 0 ? (
                <p className="muted">No expenses in this period.</p>
              ) : (
                <ul className="cat-list">
                  {byCategory.map(([name, v]) => (
                    <li key={name}>
                      <div className="cat-row">
                        <span>{name}</span>
                        <span>
                          {fmtMoney(v.total)} <span className="muted small">({v.count})</span>
                        </span>
                      </div>
                      <div className="meter">
                        <i style={{ width: `${(v.total / totals.all) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
