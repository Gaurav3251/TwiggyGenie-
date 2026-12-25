import { useEffect, useRef, useState } from "react";

/** Speech uses the browser's own engines. Chrome and Edge may process the audio on their servers. */
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void;
  onend: () => void;
  onerror: (e: { error: string }) => void;
  start(): void;
  abort(): void;
}

const engine = () => {
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export type SpeechLanguage = "en-IN" | "hi-IN";

const PROBLEMS: Record<string, string> = {
  "not-allowed": "Allow the microphone in your browser to speak.",
  "no-speech": "I did not hear anything. Try again.",
  network: "Speech recognition needs an internet connection.",
};

export function useListening(onText: (text: string, final: boolean) => void) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState("");
  const active = useRef<Recognition | null>(null);

  useEffect(() => () => active.current?.abort(), []);

  function start(lang: SpeechLanguage) {
    const Engine = engine();
    if (!Engine) return;
    stopSpeaking(); // or it would hear itself
    const r = new Engine();
    r.lang = lang;
    r.interimResults = true;
    r.onresult = ({ results }) => {
      const parts = Array.from(results);
      onText(parts.map((p) => p[0].transcript).join(" "), parts.every((p) => p.isFinal));
    };
    r.onend = () => setListening(false);
    r.onerror = ({ error }) => setProblem(PROBLEMS[error] ?? "");
    active.current = r;
    setProblem("");
    setListening(true);
    r.start();
  }

  return { supported: Boolean(engine()), listening, problem, start, stop: () => active.current?.abort() };
}

/** Text as it should be read aloud. */
export const spoken = (text: string) =>
  text.replace(/₹\s?(\d+)/g, "$1 rupees").replace(/[*•_#]/g, "").replace(/\s×\s/g, " ").replace(/ORD-\w+\s?/g, "");

export function speak(text: string, lang: SpeechLanguage) {
  if (!("speechSynthesis" in window)) return;
  const words = new SpeechSynthesisUtterance(spoken(text));
  words.lang = lang;
  speechSynthesis.cancel();
  speechSynthesis.speak(words);
}

export function stopSpeaking() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}
