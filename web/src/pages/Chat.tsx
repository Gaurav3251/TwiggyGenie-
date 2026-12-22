import { useEffect, useRef, useState, type FormEvent } from "react";
import type { ChatEvent } from "../../../shared/types.js";
import { sendChat } from "../api.js";
import { CartPanel } from "../components/CartPanel.js";

type Item =
  | { kind: "user" | "genie" | "error"; id: string; text: string }
  | { kind: "tool"; id: string; name: string; args: unknown; ok?: boolean; result?: unknown };

const EXAMPLES = ["Order something spicy under ₹300 that arrives in 30 minutes", "A light lunch for me", "Chicken biryani for two"];

/** The conversation id and messages survive a page reload within the tab. */
const stored = <T,>(key: string, fallback: () => T): T => {
  const raw = sessionStorage.getItem(key);
  return raw ? (JSON.parse(raw) as T) : fallback();
};

export function Chat() {
  const [threadId, setThreadId] = useState(() => stored("thread", () => crypto.randomUUID()));
  const [items, setItems] = useState<Item[]>(() => stored("items", () => []));
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [awaiting, setAwaiting] = useState(false);
  const [version, setVersion] = useState(0);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    sessionStorage.setItem("thread", JSON.stringify(threadId));
    sessionStorage.setItem("items", JSON.stringify(items));
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [threadId, items]);

  const add = (item: Item) => setItems((all) => [...all, item]);

  function onEvent(e: ChatEvent) {
    if (e.type === "message") add({ kind: "genie", id: crypto.randomUUID(), text: e.text });
    else if (e.type === "error") add({ kind: "error", id: crypto.randomUUID(), text: e.message });
    else if (e.type === "tool_start") add({ kind: "tool", id: e.id, name: e.name, args: e.args });
    else if (e.type === "tool_end") {
      setItems((all) => all.map((i) => (i.kind === "tool" && i.id === e.id ? { ...i, ok: e.ok, result: e.result } : i)));
      setVersion((v) => v + 1);
    } else if (e.type === "awaiting_confirmation") setAwaiting(true);
    else if (e.type === "order_placed") setVersion((v) => v + 1);
  }

  async function send(message: string) {
    if (!message.trim() || busy) return;
    setDraft("");
    setBusy(true);
    setAwaiting(false);
    add({ kind: "user", id: crypto.randomUUID(), text: message });
    try {
      await sendChat(message, threadId, onEvent);
    } catch (err) {
      add({ kind: "error", id: crypto.randomUUID(), text: (err as Error).message });
    }
    setBusy(false);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void send(draft);
  }

  function reset() {
    setThreadId(crypto.randomUUID());
    setItems([]);
    setAwaiting(false);
  }

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row">
      <section className="card flex min-h-0 flex-1 flex-col" aria-label="Chat">
        <div className="flex-1 space-y-2 overflow-y-auto" aria-live="polite">
          {!items.length && (
            <div className="space-y-2 text-sm">
              <p>Tell me what you feel like eating.</p>
              {EXAMPLES.map((x) => <button key={x} className="btn-quiet block text-left" onClick={() => void send(x)}>{x}</button>)}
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
        {awaiting && !busy && (
          <div className="flex gap-2 py-2">
            <button className="btn" onClick={() => void send("yes")}>Yes, place order</button>
            <button className="btn-quiet" onClick={() => void send("no")}>No</button>
          </div>
        )}
        <form onSubmit={submit} className="mt-2 flex gap-2">
          <input className="field" aria-label="Message" maxLength={500} placeholder="e.g. jain food, gluten free" value={draft} onChange={(e) => setDraft(e.target.value)} />
          <button className="btn" disabled={busy || !draft.trim()}>Send</button>
          <button type="button" className="btn-quiet whitespace-nowrap" disabled={busy} onClick={reset}>New chat</button>
        </form>
      </section>
      <CartPanel version={version} />
    </main>
  );
}
