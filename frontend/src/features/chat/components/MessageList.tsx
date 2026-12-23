import { useEffect, useRef } from "react";
import type { ChatItem } from "../types";

const EXAMPLES = ["Order something spicy under ₹300 that arrives in 30 minutes", "A light lunch for me", "Chicken biryani for two"];

export function MessageList({ items, busy, onExample }: { items: ChatItem[]; busy: boolean; onExample: (text: string) => void }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Braces matter: an effect must not return what scrollIntoView returns.
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [items]);

  return (
    <div className="flex-1 space-y-2 overflow-y-auto" aria-live="polite">
      {!items.length && (
        <div className="space-y-2 text-sm">
          <p>Tell me what you feel like eating.</p>
          {EXAMPLES.map((x) => <button key={x} className="btn-quiet block text-left" onClick={() => onExample(x)}>{x}</button>)}
        </div>
      )}
      {items.map((i) =>
        i.kind === "tool" ? (
          <details key={i.id} className="rounded-lg bg-slate-100 px-3 py-1 font-mono text-xs">
            <summary>{i.ok === undefined ? "⏳" : i.ok ? "✓" : "✕"} {i.name}</summary>
            <pre className="max-h-48 overflow-auto whitespace-pre-wrap">{JSON.stringify({ arguments: i.args, result: i.result }, null, 1)}</pre>
          </details>
        ) : (
          <p key={i.id} className={`w-fit max-w-[85%] rounded-xl px-3 py-2 text-sm whitespace-pre-wrap ${
            i.kind === "user" ? "ml-auto bg-orange-600 text-white" : i.kind === "error" ? "bg-red-50 text-red-700" : "bg-orange-50"}`}>
            {i.text}
          </p>
        ),
      )}
      {busy && <p className="text-sm text-slate-500">Genie is working…</p>}
      <div ref={end} />
    </div>
  );
}
