import { useState, type FormEvent } from "react";
import { Icon } from "@/components/Icon";
import { useListening, type SpeechLanguage } from "../voice";

interface Props {
  busy: boolean;
  onSend: (text: string) => void;
  language: SpeechLanguage;
  onLanguage: (language: SpeechLanguage) => void;
}

export function Composer({ busy, onSend, language, onLanguage }: Props) {
  const [draft, setDraft] = useState("");
  const voice = useListening((text, final) => {
    if (!final) return setDraft(text);
    setDraft("");
    onSend(text);
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setDraft("");
    onSend(draft);
  }

  return (
    <form onSubmit={submit}>
      <div className="flex items-center gap-1.5 rounded-full border border-line bg-canvas p-1.5 focus-within:border-accent">
        <input
          className="min-w-0 flex-1 bg-transparent px-3 outline-none placeholder:text-mute"
          aria-label="Message"
          maxLength={500}
          placeholder={voice.listening ? "Listening…" : "What do you feel like eating?"}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        {voice.supported && (
          <>
            <button
              type="button"
              className="btn-icon text-xs font-semibold"
              aria-label={`Speaking ${language === "en-IN" ? "English" : "Hindi"}. Switch language`}
              onClick={() => onLanguage(language === "en-IN" ? "hi-IN" : "en-IN")}
            >
              {language === "en-IN" ? "EN" : "हिं"}
            </button>
            <button
              type="button"
              className={`btn-icon ${voice.listening ? "animate-blink !bg-warm !text-canvas" : ""}`}
              aria-label={voice.listening ? "Stop listening" : "Speak your order"}
              aria-pressed={voice.listening}
              disabled={busy}
              onClick={() => (voice.listening ? voice.stop() : voice.start(language))}
            >
              <Icon name="mic" />
            </button>
          </>
        )}
        <button className="btn-icon !bg-accent !text-on-accent" aria-label="Send" disabled={busy || !draft.trim()}>
          <Icon name="send" />
        </button>
      </div>
      {voice.problem && <p role="alert" className="px-4 pt-1 text-sm text-danger">{voice.problem}</p>}
    </form>
  );
}
