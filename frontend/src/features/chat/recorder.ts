/** Records one spoken message and stops by itself when the speaker does. */
export interface Recording {
  audio: Promise<Blob | null>; // null when nobody spoke
  stop(): void;
  cancel(): void;
}

const FORMATS = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];
const LONGEST = 20_000;
const PAUSE = 1_800; // this much quiet after speech ends the recording
const NO_SPEECH = 8_000;
const LOUD = 0.015;
const CHECK = 100;

const format = () => FORMATS.find((f) => MediaRecorder.isTypeSupported(f));

export const canRecord = () => "mediaDevices" in navigator && "MediaRecorder" in window && Boolean(format());

/** Decides when to stop, from how loud each moment is. */
export function pauseDetector() {
  let elapsed = 0;
  let quiet = 0;
  let spoke = false;
  return {
    get spoke() {
      return spoke;
    },
    /** True when the recording should end. */
    hear(loudness: number, ms: number) {
      elapsed += ms;
      quiet = loudness > LOUD ? 0 : quiet + ms;
      spoke ||= loudness > LOUD;
      return elapsed >= LONGEST || (spoke ? quiet >= PAUSE : elapsed >= NO_SPEECH);
    },
  };
}

export async function record(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const recorder = new MediaRecorder(stream, { mimeType: format(), audioBitsPerSecond: 32_000 });
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  context.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  const pause = pauseDetector();
  const chunks: Blob[] = [];
  let silent = false;
  let cancelled = false;

  const end = () => recorder.state !== "inactive" && recorder.stop();
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    const loudness = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
    if (!pause.hear(loudness, CHECK)) return;
    silent = !pause.spoke;
    end();
  }, CHECK);

  const audio = new Promise<Blob | null>((resolve) => {
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = () => {
      clearInterval(timer);
      stream.getTracks().forEach((track) => track.stop());
      void context.close();
      resolve(silent || cancelled ? null : new Blob(chunks, { type: recorder.mimeType }));
    };
  });
  recorder.start();
  return {
    audio,
    stop: end,
    cancel: () => {
      cancelled = true;
      end();
    },
  };
}
