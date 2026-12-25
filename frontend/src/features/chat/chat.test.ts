import { describe, expect, it } from "vitest";
import { applyEvent } from "./reduce";
import { describe as explain } from "./trace";
import type { ChatEvent, ChatItem } from "./types";
import { spoken } from "./voice";

const play = (events: ChatEvent[]) => {
  let n = 0;
  return events.reduce<ChatItem[]>((items, e) => applyEvent(items, e, () => `id${++n}`), []);
};

describe("streamed replies", () => {
  it("grow as text arrives, then become one message", () => {
    const partial = play([{ type: "delta", text: "Try the " }, { type: "delta", text: "dosa" }]);
    expect(partial).toMatchObject([{ kind: "genie", text: "Try the dosa", draft: true }]);
    const done = play([{ type: "delta", text: "Try" }, { type: "message", text: "Try the dosa." }]);
    expect(done).toEqual([{ kind: "genie", id: "id2", text: "Try the dosa." }]);
  });

  it("drop a half-written reply when Genie uses a tool or fails", () => {
    const tool = play([{ type: "delta", text: "Let me" }, { type: "tool_start", id: "t", name: "view_cart", args: {} }]);
    expect(tool.map((i) => i.kind)).toEqual(["tool"]);
    expect(play([{ type: "delta", text: "Hm" }, { type: "error", message: "busy" }])).toMatchObject([{ kind: "error" }]);
  });

  it("show the order once it is placed", () => {
    expect(play([{ type: "order_placed", orderId: "ORD-1" }])).toMatchObject([{ kind: "order", orderId: "ORD-1" }]);
  });
});

describe("tool trace", () => {
  const step = (name: string, args: unknown, ok?: boolean, result?: unknown) => explain({ kind: "tool", id: "1", name, args, ok, result });

  it("describes a search in plain words", () => {
    const args = { query: "biryani", max_price: 300, min_spice: 3, exclude_allergens: ["tree_nut"] };
    expect(step("search_restaurants", args, true, { total_restaurants: 1 })).toEqual({
      label: "Searched “biryani”, under ₹300, spicy, no tree nut",
      outcome: "1 place found",
    });
  });

  it("says why a step failed", () => {
    const error = { error: { code: "unsafe_dish", message: "Contains peanut" } };
    expect(step("add_to_cart", {}, false, error).outcome).toBe("Contains peanut");
  });
});

it("reads prices and lists naturally", () => {
  expect(spoken("• 2 × **Dosa** ₹544")).toBe(" 2 Dosa 544 rupees");
});
