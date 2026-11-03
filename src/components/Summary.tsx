import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import type { Method } from "../api";
import { fmtMoney } from "../util";
import { METHOD_ICON, METHOD_LABEL } from "./MethodBadge";
import type { Totals } from "./useExpenses";

export default function Summary({ totals }: { totals: Totals }) {
  const { income, expense } = totals;
  const net = income.all - expense.all;
  const count = income.count + expense.count;
  return (
    <div className="summary">
      <div className="stat stat-total glass">
        <span className="stat-label">Balance (income − expenses)</span>
        <span className={`stat-value ${net < 0 ? "neg" : ""}`}>{fmtMoney(net)}</span>
        <div className="in-out">
          <span className="k-income">
            <ArrowDownLeft size={15} /> {fmtMoney(income.all)}
          </span>
          <span className="k-expense">
            <ArrowUpRight size={15} /> {fmtMoney(expense.all)}
          </span>
        </div>
        <span className="stat-sub">
          {count} entr{count === 1 ? "y" : "ies"}
        </span>
      </div>
      {(["cash", "card", "other"] as Method[]).map(m => {
        const Icon = METHOD_ICON[m];
        const methodNet = income[m] - expense[m];
        return (
          <div key={m} className={`stat glass m-${m}`}>
            <span className="stat-label">
              <Icon size={15} /> {METHOD_LABEL[m]}
            </span>
            <span className={`stat-value sm ${methodNet < 0 ? "neg" : ""}`}>{fmtMoney(methodNet)}</span>
            <div className="in-out sm">
              <span className="k-income">+{fmtMoney(income[m])}</span>
              <span className="k-expense">−{fmtMoney(expense[m])}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
