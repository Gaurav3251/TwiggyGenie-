/** Splits a server-sent event buffer into complete events and the unfinished rest. */
export function parseSse(buffer: string): { events: unknown[]; rest: string } {
  const parts = buffer.split("\n\n");
  const rest = parts.pop() ?? "";
  const events = parts.filter((p) => p.startsWith("data: ")).map((p) => JSON.parse(p.slice(6)));
  return { events, rest };
}
