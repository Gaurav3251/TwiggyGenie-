/** Genie's view of the MCP server: it uses the same tools as any other client. */
import { Client, StreamableHTTPClientTransport, type Transport } from "@modelcontextprotocol/client";

export interface ToolSpec {
  name: string;
  description: string;
  schema: Record<string, unknown>;
}
export interface ToolResult {
  ok: boolean;
  data: any;
}
export interface Toolbox {
  specs: ToolSpec[];
  call(name: string, args: Record<string, unknown>): Promise<ToolResult>;
  close(): Promise<void>;
}

// Gemini rejects some JSON Schema keywords. The server still validates every call.
function simplify(node: unknown): any {
  if (Array.isArray(node)) return node.map(simplify);
  if (!node || typeof node !== "object") return node;
  return Object.fromEntries(
    Object.entries(node)
      .filter(([k]) => !["$schema", "additionalProperties", "default"].includes(k))
      .map(([k, v]) => [k, simplify(v)]),
  );
}

export async function connect(transport: Transport): Promise<Toolbox> {
  const client = new Client({ name: "genie", version: "1.0.0" });
  await client.connect(transport);
  const { tools } = await client.listTools();
  return {
    specs: tools.map((t) => ({ name: t.name, description: t.description ?? "", schema: simplify(t.inputSchema) })),
    async call(name, args) {
      const res = await client.callTool({ name, arguments: args });
      const text = (res.content as { type: string; text?: string }[]).find((c) => c.type === "text")?.text ?? "";
      let data: unknown = res.structuredContent;
      if (!data) {
        try {
          data = JSON.parse(text);
        } catch {
          data = { error: { code: "tool_error", message: text } };
        }
      }
      return { ok: !res.isError, data };
    },
    close: () => client.close(),
  };
}

export const connectHttp = (url: string, token: string) =>
  connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
