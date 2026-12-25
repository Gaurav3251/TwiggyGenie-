import type { ReactNode } from "react";
import { Icon } from "@/components/Icon";
import type { useChat } from "../useChat";
import type { SpeechLanguage } from "../voice";
import { Composer } from "./Composer";
import { MessageList } from "./MessageList";

interface Props {
  chat: ReturnType<typeof useChat>;
  welcome: ReactNode;
  renderOrder: (orderId: string) => ReactNode;
  language: SpeechLanguage;
  onLanguage: (language: SpeechLanguage) => void;
  readAloud: boolean;
  onReadAloud: (on: boolean) => void;
}

export function ChatPanel({ chat, welcome, renderOrder, language, onLanguage, readAloud, onReadAloud }: Props) {
  const { items, busy, awaiting, send, reset } = chat;
  return (
    <section className="card flex min-h-0 min-w-0 flex-1 flex-col gap-3 !p-4 md:!p-5" aria-label="Chat with Genie">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Genie</h1>
        <div className="flex gap-1.5">
          <button className="btn-icon" aria-label="Read replies aloud" aria-pressed={readAloud} onClick={() => onReadAloud(!readAloud)}>
            <Icon name={readAloud ? "sound" : "mute"} />
          </button>
          <button className="btn-quiet" disabled={busy || !items.length} onClick={reset}>New chat</button>
        </div>
      </header>
      <MessageList items={items} busy={busy} welcome={welcome} renderOrder={renderOrder} />
      {awaiting && !busy && (
        <div className="flex animate-rise flex-wrap gap-2">
          <button className="btn" onClick={() => void send("yes")}><Icon name="check" className="size-4" /> Yes, place order</button>
          <button className="btn-quiet" onClick={() => void send("no")}>Not now</button>
        </div>
      )}
      <Composer busy={busy} onSend={(text) => void send(text)} language={language} onLanguage={onLanguage} />
    </section>
  );
}
