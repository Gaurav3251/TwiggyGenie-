import { useState, type FormEvent } from "react";
import { useChat } from "../useChat";
import { MessageList } from "./MessageList";

export function ChatPanel({ onActivity }: { onActivity: () => void }) {
  const { items, busy, awaiting, send, reset } = useChat(onActivity);
  const [draft, setDraft] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    setDraft("");
    void send(draft);
  }

  return (
    <section className="card flex min-h-0 flex-1 flex-col" aria-label="Chat">
      <MessageList items={items} busy={busy} onExample={(x) => void send(x)} />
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
  );
}
