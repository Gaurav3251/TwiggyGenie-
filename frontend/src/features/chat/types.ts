/** One event of the streaming chat endpoint. */
export type ChatEvent =
  | { type: "tool_start"; id: string; name: string; args: unknown }
  | { type: "tool_end"; id: string; name: string; ok: boolean; result: unknown }
  | { type: "delta"; text: string }
  | { type: "message"; text: string }
  | { type: "awaiting_confirmation"; total: number; large: boolean }
  | { type: "order_placed"; orderId: string }
  | { type: "error"; message: string }
  | { type: "done" };

export interface ToolStep {
  kind: "tool";
  id: string;
  name: string;
  args: unknown;
  ok?: boolean;
  result?: unknown;
}

export type ChatItem =
  | { kind: "user" | "genie" | "error"; id: string; text: string; draft?: boolean }
  | { kind: "order"; id: string; orderId: string }
  | ToolStep;
