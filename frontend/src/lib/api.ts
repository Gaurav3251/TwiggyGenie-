import { session } from "./session";
import { parseSse } from "./sse";

const headers = () => ({
  "Content-Type": "application/json",
  ...(session.token ? { Authorization: `Bearer ${session.token}` } : {}),
});

/** A failure the server explained. `code` lets a screen react to a particular one. */
export class ApiError extends Error {
  constructor(
    message: string,
    public code = "",
  ) {
    super(message);
  }
}

export async function api<T>(path: string, body?: unknown, method = body ? "POST" : "GET", extra: Record<string, string> = {}): Promise<T> {
  return answer<T>(await fetch(`/api${path}`, { method, headers: { ...headers(), ...extra }, body: body ? JSON.stringify(body) : undefined }));
}

/** Sends a file as it is, such as a voice recording. */
export async function upload<T>(path: string, file: Blob): Promise<T> {
  return answer<T>(await fetch(`/api${path}`, { method: "POST", headers: { ...headers(), "Content-Type": file.type }, body: file }));
}

async function answer<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error?.message ?? `Request failed (${res.status})`, data.error?.code);
  return data as T;
}

/** Reads a server-sent event stream. fetch is used because EventSource cannot send the token. */
export async function stream<T>(path: string, init: RequestInit, onData: (data: T) => void) {
  const res = await fetch(`/api${path}`, { ...init, headers: headers() });
  if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error?.message ?? "Request failed");
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    const parsed = parseSse(buffer + value);
    buffer = parsed.rest;
    for (const event of parsed.events) onData(event as T);
  }
}
