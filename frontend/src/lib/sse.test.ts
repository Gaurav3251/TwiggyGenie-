import { describe, expect, it } from "vitest";
import { parseSse } from "./sse";

describe("parseSse", () => {
  it("keeps a half-received event for the next chunk", () => {
    const first = parseSse('data: {"a":1}\n\ndata: {"b"');
    expect(first.events).toEqual([{ a: 1 }]);
    expect(parseSse(first.rest + ':2}\n\n').events).toEqual([{ b: 2 }]);
  });
});
