import { useEffect, useRef, useState } from "react";
import { ApiError, upload } from "@/lib/api";
import { canRecord, record, type Recording } from "./recorder";

/** The browser's own engine, used only when the server cannot listen. Chrome and Edge may process the audio on their servers. */
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend: () => void;
  onerror: (e: { error: string }) => void;
  start(): void;
  stop(): void;
  abort(): void;
}

const engine = () => {
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export type SpeechLanguage = "en-IN" | "hi-IN";

const NOT_ALLOWED = "Allow the microphone in your browser to speak.";
const SILENCE = "I did not hear anything. Try again.";
const PROBLEMS: Record<string, string> = {
  "not-allowed": NOT_ALLOWED,
  "no-speech": SILENCE,
  network: "Speech recognition needs an internet connection.",
};

/** Turns speech into text for the message box. Nothing is sent to Genie until the user presses send. */
export function useListening(onText: (text: string) => void) {
  const [state, setState] = useState<"idle" | "listening" | "working">("idle");
  const [problem, setProblem] = useState("");
  const [browserOnly, setBrowserOnly] = useState(!canRecord());
  const recording = useRef<Recording | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const gone = useRef(false);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      recording.current?.cancel();
      recognition.current?.abort();
    };
  }, []);

  async function listenOnServer() {
    setState("listening");
    try {
      const active = await record();
      if (gone.current) return active.cancel();
      recording.current = active;
      const audio = await active.audio;
      if (gone.current) return;
      if (!audio) return setProblem(SILENCE);
      setState("working");
      onText((await upload<{ text: string }>("/voice", audio)).text);
    } catch (err) {
      if (err instanceof DOMException) setProblem(err.name === "NotAllowedError" ? NOT_ALLOWED : "No microphone was found.");
      else if (err instanceof ApiError && err.code === "no_speech") setProblem(err.message);
      else if (engine()) {
        setBrowserOnly(true);
        setProblem("Voice is busy. Choose EN or हिं, then tap the mic to use your browser's own speech recognition.");
      } else setProblem("Voice is busy right now. Please type instead.");
    } finally {
      recording.current = null;
      setState("idle");
    }
  }

  function listenInBrowser(language: SpeechLanguage) {
    const Engine = engine();
    if (!Engine) return;
    const r = new Engine();
    r.lang = language;
    r.interimResults = true;
    r.onresult = ({ results }) => onText(Array.from(results, (p) => p[0].transcript).join(" "));
    r.onend = () => setState("idle");
    r.onerror = ({ error }) => setProblem(PROBLEMS[error] ?? "");
    recognition.current = r;
    setState("listening");
    r.start();
  }

  return {
    supported: !browserOnly || Boolean(engine()),
    browserOnly,
    state,
    problem,
    start: (language: SpeechLanguage) => {
      stopSpeaking(); // or it would hear itself
      setProblem("");
      if (browserOnly) listenInBrowser(language);
      else void listenOnServer();
    },
    stop: () => {
      recording.current?.stop();
      recognition.current?.stop();
    },
  };
}

/** Text as it should be read aloud. */
export const spoken = (text: string) =>
  text.replace(/₹\s?([\d,]*\d)/g, "$1 rupees").replace(/[*•_#]/g, "").replace(/\s×\s/g, " ").replace(/\s·\s/g, ", ").replace(/ORD-\w+\s?/g, "");

const HINDI = /[\u0900-\u097f]|\b(hai|hain|aapka|aapke|aapki|aap|kya|chahiye|karo|karein|karna|nahi|haan|mein|lagbhag|kuch|liye)\b/i;

/** Hindi and Hinglish sound right only in a Hindi or Indian voice. Online voices sound more natural than installed ones. */
export function pickVoice<V extends { lang: string; name: string }>(text: string, voices: V[]): V | undefined {
  const wanted = HINDI.test(text) ? ["hi", "en-in"] : ["en-in", "en"];
  for (const lang of wanted) {
    const fits = voices.filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith(lang));
    if (fits.length) return fits.find((v) => /natural|google/i.test(v.name)) ?? fits[0];
  }
}

export function speak(text: string) {
  if (!("speechSynthesis" in window)) return;
  const words = spoken(text);
  const voice = pickVoice(words, speechSynthesis.getVoices());
  speechSynthesis.cancel();
  // Chrome stops in the middle of long texts, so each sentence is spoken on its own.
  for (const sentence of words.split(/(?<=[.!?।])\s+|\n+/).filter((s) => s.trim())) {
    const part = new SpeechSynthesisUtterance(sentence);
    if (voice) part.voice = voice;
    part.lang = voice?.lang ?? (HINDI.test(words) ? "hi-IN" : "en-IN");
    speechSynthesis.speak(part);
  }
}

/** Browsers load their voices late: asking early means they are ready for the first reply. */
export function prepareVoices() {
  if ("speechSynthesis" in window) speechSynthesis.getVoices();
}

export function stopSpeaking() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}
