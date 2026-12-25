import type { ChatEvent, ChatItem } from "./types";

const settled = (items: ChatItem[]) => items.filter((i) => !("draft" in i && i.draft));

/** Applies one server event. Streamed text sits in a draft until the full message replaces it. */
export function applyEvent(items: ChatItem[], e: ChatEvent, id: () => string = () => crypto.randomUUID()): ChatItem[] {
  switch (e.type) {
    case "delta": {
      const last = items.at(-1);
      if (last?.kind === "genie" && last.draft) return [...items.slice(0, -1), { ...last, text: last.text + e.text }];
      return [...items, { kind: "genie", id: id(), text: e.text, draft: true }];
    }
    case "message":
      return [...settled(items), { kind: "genie", id: id(), text: e.text }];
    case "error":
      return [...settled(items), { kind: "error", id: id(), text: e.message }];
    case "tool_start":
      return [...settled(items), { kind: "tool", id: e.id, name: e.name, args: e.args }];
    case "tool_end":
      return items.map((i) => (i.kind === "tool" && i.id === e.id ? { ...i, ok: e.ok, result: e.result } : i));
    case "order_placed":
      return [...items, { kind: "order", id: id(), orderId: e.orderId }];
    default:
      return items;
  }
}
