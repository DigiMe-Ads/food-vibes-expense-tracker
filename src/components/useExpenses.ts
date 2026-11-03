import { useEffect, useState } from "react";
import { api, type Expense, type Kind, type Method } from "../api";
import type { Range } from "./PeriodPicker";

export function useExpenses(range: Range, version: number) {
  const [rows, setRows] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    api
      .listExpenses(range.from, range.to)
      .then(r => alive && setRows(r))
      .catch(e => alive && setError((e as Error).message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [range.from, range.to, version]);

  return { rows, loading, error };
}

export type MethodTotals = Record<Method, number> & { all: number; count: number };
export type Totals = Record<Kind, MethodTotals>;

const empty = (): MethodTotals => ({ cash: 0, card: 0, other: 0, all: 0, count: 0 });

/** Income and expense totals, each split by payment method. */
export function totalsByMethod(rows: Expense[]): Totals {
  const t: Totals = { expense: empty(), income: empty() };
  for (const r of rows) {
    const k = t[r.kind];
    k[r.method] += r.amount;
    k.all += r.amount;
    k.count += 1;
  }
  return t;
}
