import { session } from "./session";
import { parseSse } from "./sse";

const headers = () => ({
  "Content-Type": "application/json",
  ...(session.token ? { Authorization: `Bearer ${session.token}` } : {}),
});

export async function api<T>(path: string, body?: unknown, method = body ? "POST" : "GET"): Promise<T> {
  const res = await fetch(`/api${path}`, { method, headers: headers(), body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error?.message ?? `Request failed (${res.status})`);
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
