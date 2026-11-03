const money = new Intl.NumberFormat("en-LK", { style: "currency", currency: "LKR", minimumFractionDigits: 2 });

export const fmtMoney = (n: number) => money.format(n);

/** Local-date ISO string (yyyy-mm-dd), not UTC, so "today" matches the user's calendar. */
export function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const today = () => isoDate(new Date());

export function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", opts);
}

export type PeriodKey = "this-month" | "last-month" | "last-7" | "this-year" | "custom";

export const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "this-month", label: "This month" },
  { key: "last-month", label: "Last month" },
  { key: "last-7", label: "Last 7 days" },
  { key: "this-year", label: "This year" },
  { key: "custom", label: "Custom" },
];

export function periodRange(key: PeriodKey): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (key) {
    case "last-month":
      return { from: isoDate(new Date(y, m - 1, 1)), to: isoDate(new Date(y, m, 0)) };
    case "last-7":
      return { from: isoDate(new Date(y, m, now.getDate() - 6)), to: isoDate(now) };
    case "this-year":
      return { from: `${y}-01-01`, to: `${y}-12-31` };
    default:
      return { from: isoDate(new Date(y, m, 1)), to: isoDate(new Date(y, m + 1, 0)) };
  }
}

export function daysBetween(from: string, to: string) {
  const a = new Date(`${from}T00:00:00`);
  const b = new Date(`${to}T00:00:00`);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const blob = new Blob([rows.map(r => r.map(esc).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Income counts positive, expenses negative. */
export const signed = (e: { kind: "expense" | "income"; amount: number }) => (e.kind === "income" ? e.amount : -e.amount);

export const fmtSigned = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmtMoney(Math.abs(n))}`;

const num = new Intl.NumberFormat("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Plain number without the currency symbol, for tables whose header already says LKR. */
export const fmtNum = (n: number) => num.format(n);

export const fmtNumSigned = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${num.format(Math.abs(n))}`;
