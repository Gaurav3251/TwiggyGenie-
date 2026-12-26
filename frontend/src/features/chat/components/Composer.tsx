import { useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/Icon";
import { useListening, type SpeechLanguage } from "../voice";

interface Props {
  busy: boolean;
  onSend: (text: string) => void;
}

const PLACEHOLDER = {
  idle: "What do you feel like eating?",
  listening: "Listening… English, Hindi or both",
  working: "Writing down what you said…",
};

export function Composer({ busy, onSend }: Props) {
  const [draft, setDraft] = useState("");
  const [language, setLanguage] = useState<SpeechLanguage>("en-IN");
  const box = useRef<HTMLInputElement>(null);
  // The words go into the message box, so a wrong one can be corrected before Genie acts on it.
  const voice = useListening((text) => {
    setDraft(text);
    box.current?.focus();
  });
  const listening = voice.state === "listening";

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
          ref={box}
          className="min-w-0 flex-1 bg-transparent px-3 outline-none placeholder:text-mute"
          aria-label="Message"
          maxLength={500}
          placeholder={PLACEHOLDER[voice.state]}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        {voice.supported && (
          <>
            {voice.browserOnly && <button
              type="button"
              className="btn-icon text-xs font-semibold"
              aria-label={`Speaking ${language === "en-IN" ? "English" : "Hindi"}. Switch language`}
              onClick={() => setLanguage(language === "en-IN" ? "hi-IN" : "en-IN")}
            >
              {language === "en-IN" ? "EN" : "हिं"}
            </button>}
            <button
              type="button"
              className={`btn-icon ${listening ? "animate-blink !bg-warm !text-canvas" : ""}`}
              aria-label={listening ? "Stop listening" : "Speak your order"}
              aria-pressed={listening}
              disabled={busy || voice.state === "working"}
              onClick={() => (listening ? voice.stop() : voice.start(language))}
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
