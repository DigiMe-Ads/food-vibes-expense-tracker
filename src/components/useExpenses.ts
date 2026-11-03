import { useEffect, useState } from "react";
import { api, type Expense, type Method } from "../api";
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

export function totalsByMethod(rows: Expense[]) {
  const t: Record<Method, number> & { all: number } = { cash: 0, card: 0, other: 0, all: 0 };
  for (const r of rows) {
    t[r.method] += r.amount;
    t.all += r.amount;
  }
  return t;
}
