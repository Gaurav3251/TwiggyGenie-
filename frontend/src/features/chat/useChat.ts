import { useEffect, useState } from "react";
import { sendChat } from "./api/chat";
import type { ChatEvent, ChatItem } from "./types";

/** The conversation id and messages survive a page reload within the tab. */
const stored = <T,>(key: string, fallback: () => T): T => {
  const raw = sessionStorage.getItem(key);
  return raw ? (JSON.parse(raw) as T) : fallback();
};

/** `onActivity` fires when the cart or orders may have changed. */
export function useChat(onActivity: () => void) {
  const [threadId, setThreadId] = useState(() => stored("thread", () => crypto.randomUUID()));
  const [items, setItems] = useState<ChatItem[]>(() => stored("items", () => []));
  const [busy, setBusy] = useState(false);
  const [awaiting, setAwaiting] = useState(false);

  useEffect(() => {
    sessionStorage.setItem("thread", JSON.stringify(threadId));
    sessionStorage.setItem("items", JSON.stringify(items));
  }, [threadId, items]);

  const add = (item: ChatItem) => setItems((all) => [...all, item]);

  function onEvent(e: ChatEvent) {
    if (e.type === "message") add({ kind: "genie", id: crypto.randomUUID(), text: e.text });
    else if (e.type === "error") add({ kind: "error", id: crypto.randomUUID(), text: e.message });
    else if (e.type === "tool_start") add({ kind: "tool", id: e.id, name: e.name, args: e.args });
    else if (e.type === "tool_end") {
      setItems((all) => all.map((i) => (i.kind === "tool" && i.id === e.id ? { ...i, ok: e.ok, result: e.result } : i)));
      onActivity();
    } else if (e.type === "awaiting_confirmation") setAwaiting(true);
    else if (e.type === "order_placed") onActivity();
  }

  async function send(message: string) {
    if (!message.trim() || busy) return;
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

  function reset() {
    setThreadId(crypto.randomUUID());
    setItems([]);
    setAwaiting(false);
  }

  return { items, busy, awaiting, send, reset };
}
