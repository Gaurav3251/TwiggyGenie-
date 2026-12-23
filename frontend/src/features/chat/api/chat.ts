import { stream } from "@/lib/api";
import type { ChatEvent } from "../types";

export const sendChat = (message: string, threadId: string, onEvent: (e: ChatEvent) => void) =>
  stream("/chat", { method: "POST", body: JSON.stringify({ message, threadId }) }, onEvent);
