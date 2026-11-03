import { useMemo, useRef, useState } from "react";

type ToastState = { msg: string; kind: "ok" | "error"; id: number } | null;
export type ShowToast = (msg: string, kind?: "ok" | "error") => void;

export function useToast() {
  const [state, setState] = useState<ToastState>(null);
  const timer = useRef<number>(undefined);
  const show = useMemo<ShowToast>(
    () => (msg, kind = "ok") => {
      window.clearTimeout(timer.current);
      setState({ msg, kind, id: Date.now() });
      timer.current = window.setTimeout(() => setState(null), 3200);
    },
    [],
  );
  return useMemo(() => ({ state, show }), [state, show]);
}

export function Toast({ state }: { state: ToastState }) {
  if (!state) return null;
  return (
    <div key={state.id} className={`toast glass ${state.kind}`} role="status">
      {state.msg}
    </div>
  );
}
