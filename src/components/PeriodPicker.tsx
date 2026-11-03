import { useEffect, useState } from "react";
import { type PeriodKey, PERIODS, periodRange } from "../util";

export interface Range {
  from: string;
  to: string;
}

/** Period chips plus from/to inputs when "Custom" is picked. Reports the chosen range via onChange. */
export function usePeriod(initial: PeriodKey = "this-month") {
  const [key, setKey] = useState<PeriodKey>(initial);
  const [range, setRange] = useState<Range>(() => periodRange(initial));
  useEffect(() => {
    if (key !== "custom") setRange(periodRange(key));
  }, [key]);
  return { key, setKey, range, setRange };
}

export default function PeriodPicker({ period }: { period: ReturnType<typeof usePeriod> }) {
  const { key, setKey, range, setRange } = period;
  return (
    <div className="period">
      <div className="chips">
        {PERIODS.map(p => (
          <button type="button" key={p.key} className={`chip ${key === p.key ? "active" : ""}`} onClick={() => setKey(p.key)}>
            {p.label}
          </button>
        ))}
      </div>
      {key === "custom" && (
        <div className="custom-range">
          <input type="date" value={range.from} max={range.to} onChange={e => e.target.value && setRange(r => ({ ...r, from: e.target.value }))} aria-label="From" />
          <span className="muted">to</span>
          <input type="date" value={range.to} min={range.from} onChange={e => e.target.value && setRange(r => ({ ...r, to: e.target.value }))} aria-label="To" />
        </div>
      )}
    </div>
  );
}
