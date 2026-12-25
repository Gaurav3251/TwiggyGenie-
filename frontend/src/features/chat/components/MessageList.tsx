import { useEffect, useRef, type ReactNode } from "react";
import type { ChatItem, ToolStep } from "../types";
import { ToolSteps } from "./ToolSteps";

const BUBBLE = {
  user: "ml-auto rounded-br-lg bg-accent text-on-accent",
  genie: "rounded-bl-lg bg-raised",
  error: "rounded-bl-lg bg-raised text-danger",
};

/** The model marks bold text with asterisks. Nothing else is interpreted. */
const withBold = (text: string) => text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));

/** Steps in a row are shown as one group. */
function grouped(items: ChatItem[]): (Exclude<ChatItem, ToolStep> | ToolStep[])[] {
  const groups: (Exclude<ChatItem, ToolStep> | ToolStep[])[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (item.kind !== "tool") groups.push(item);
    else if (Array.isArray(last)) last.push(item);
    else groups.push([item]);
  }
  return groups;
}

interface Props {
  items: ChatItem[];
  busy: boolean;
  /** Shown before the first message. */
  welcome: ReactNode;
  renderOrder: (orderId: string) => ReactNode;
}

export function MessageList({ items, busy, welcome, renderOrder }: Props) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Braces matter: an effect must not return what scrollIntoView returns.
    end.current?.scrollIntoView({ block: "nearest" });
  }, [items, busy]);

  const last = items.at(-1);
  // Also between tool steps, or the page would look frozen while Genie works out its answer.
  const waiting = busy && (last?.kind === "user" || (last?.kind === "tool" && last.ok !== undefined));

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1" aria-live="polite">
      {!items.length && welcome}
      {grouped(items).map((item) =>
        Array.isArray(item) ? (
          <ToolSteps key={item[0].id} steps={item} />
        ) : item.kind === "order" ? (
          <div key={item.id} className="max-w-md animate-rise">{renderOrder(item.orderId)}</div>
        ) : (
          <p key={item.id} className={`w-fit max-w-[88%] animate-rise rounded-3xl px-4 py-2.5 whitespace-pre-wrap ${BUBBLE[item.kind]}`}>
            {withBold(item.text)}
          </p>
        ),
      )}
      {waiting && (
        <p className="flex w-fit items-center gap-2 rounded-3xl bg-raised px-4 py-2.5 text-sm text-mute">
          <span className="size-2 animate-blink rounded-full bg-warm" /> Genie is thinking
        </p>
      )}
      <div ref={end} />
    </div>
  );
}
