import { useEffect, useState } from "react";
import { sendChat } from "./api/chat";
import { applyEvent } from "./reduce";
import type { ChatEvent, ChatItem } from "./types";

/** The conversation id and messages survive a page reload within the tab. */
const stored = <T,>(key: string, fallback: () => T): T => {
  const raw = sessionStorage.getItem(key);
  return raw ? (JSON.parse(raw) as T) : fallback();
};

interface Options {
  /** The cart or orders may have changed. */
  onActivity: () => void;
  onReply: (text: string) => void;
}

export function useChat({ onActivity, onReply }: Options) {
  const [threadId, setThreadId] = useState(() => stored("thread", () => crypto.randomUUID()));
  const [items, setItems] = useState<ChatItem[]>(() => stored("items", () => []));
  const [busy, setBusy] = useState(false);
  const [awaiting, setAwaiting] = useState(false);

  useEffect(() => {
    sessionStorage.setItem("thread", JSON.stringify(threadId));
    sessionStorage.setItem("items", JSON.stringify(items));
  }, [threadId, items]);

  function onEvent(e: ChatEvent) {
    setItems((all) => applyEvent(all, e));
    if (e.type === "message") onReply(e.text);
    else if (e.type === "awaiting_confirmation") setAwaiting(true);
    else if (e.type === "tool_end" || e.type === "order_placed") onActivity();
  }

  async function send(message: string) {
    const text = message.trim();
    if (!text || busy) return;
    setBusy(true);
    setAwaiting(false);
    setItems((all) => [...all, { kind: "user", id: crypto.randomUUID(), text }]);
    try {
      await sendChat(text, threadId, onEvent);
    } catch (err) {
      onEvent({ type: "error", message: (err as Error).message });
    }
    setBusy(false);
  }

  function reset() {
    setThreadId(crypto.randomUUID());
    setItems([]);
    setAwaiting(false);
  }

  /** Orders placed outside the chat are followed here too. */
  const followOrder = (orderId: string) => {
    setAwaiting(false);
    onEvent({ type: "order_placed", orderId });
  };

  return { items, busy, awaiting, send, reset, followOrder };
}
