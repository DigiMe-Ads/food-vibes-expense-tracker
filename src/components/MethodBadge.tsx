import { Banknote, CreditCard, Wallet } from "lucide-react";
import type { Method } from "../api";

export const METHOD_ICON: Record<Method, typeof Banknote> = { cash: Banknote, card: CreditCard, other: Wallet };
export const METHOD_LABEL: Record<Method, string> = { cash: "Cash", card: "Card", other: "Other" };

export default function MethodBadge({ method }: { method: Method }) {
  const Icon = METHOD_ICON[method];
  return (
    <span className={`badge m-${method}`}>
      <Icon size={14} /> {METHOD_LABEL[method]}
    </span>
  );
}
