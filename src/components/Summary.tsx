import type { Method } from "../api";
import { fmtMoney } from "../util";
import { METHOD_ICON, METHOD_LABEL } from "./MethodBadge";
import type { totalsByMethod } from "./useExpenses";

export default function Summary({ totals, count }: { totals: ReturnType<typeof totalsByMethod>; count: number }) {
  return (
    <div className="summary">
      <div className="stat stat-total glass">
        <span className="stat-label">Total spent</span>
        <span className="stat-value">{fmtMoney(totals.all)}</span>
        <span className="stat-sub">
          {count} expense{count === 1 ? "" : "s"}
        </span>
      </div>
      {(["cash", "card", "other"] as Method[]).map(m => {
        const Icon = METHOD_ICON[m];
        const pct = totals.all ? Math.round((totals[m] / totals.all) * 100) : 0;
        return (
          <div key={m} className={`stat glass m-${m}`}>
            <span className="stat-label">
              <Icon size={15} /> {METHOD_LABEL[m]}
            </span>
            <span className="stat-value sm">{fmtMoney(totals[m])}</span>
            <div className="meter">
              <i style={{ width: `${pct}%` }} />
            </div>
            <span className="stat-sub">{pct}% of total</span>
          </div>
        );
      })}
    </div>
  );
}
