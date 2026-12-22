import type { ChatEvent, OrderView, Profile } from "../../shared/types.js";

export type User = Profile & { id: number; email: string };

export const session = {
  get token() {
    return localStorage.getItem("token");
  },
  set(token: string) {
    localStorage.setItem("token", token);
  },
  clear() {
    localStorage.removeItem("token");
    sessionStorage.clear();
  },
};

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
async function stream<T>(path: string, init: RequestInit, onData: (data: T) => void) {
  const res = await fetch(`/api${path}`, { ...init, headers: headers() });
  if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error?.message ?? "Request failed");
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value;
    const parts = buffer.split("\n\n");
    buffer = parts.pop()!;
    for (const part of parts) if (part.startsWith("data: ")) onData(JSON.parse(part.slice(6)) as T);
  }
}

export const sendChat = (message: string, threadId: string, onEvent: (e: ChatEvent) => void) =>
  stream("/chat", { method: "POST", body: JSON.stringify({ message, threadId }) }, onEvent);

export const watchOrder = (id: string, signal: AbortSignal, onOrder: (o: OrderView) => void) =>
  stream(`/orders/${id}/stream`, { signal }, onOrder);
