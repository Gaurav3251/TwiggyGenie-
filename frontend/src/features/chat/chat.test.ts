import { describe, expect, it } from "vitest";
import { applyEvent } from "./reduce";
import { describe as explain } from "./trace";
import type { ChatEvent, ChatItem } from "./types";
import { pauseDetector } from "./recorder";
import { pickVoice, spoken } from "./voice";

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

describe("read aloud", () => {
  const voices = [
    { name: "Microsoft Zira", lang: "en-US" },
    { name: "Microsoft Heera", lang: "en-IN" },
    { name: "Microsoft Neerja Online (Natural)", lang: "en-IN" },
    { name: "Google हिन्दी", lang: "hi_IN" },
  ];
  it("uses a Hindi voice for Hindi and Hinglish, and an Indian one for English", () => {
    expect(pickVoice("आपका ऑर्डर", voices)?.lang).toBe("hi_IN");
    expect(pickVoice("Aapka order lagbhag 30 minute mein", voices)?.lang).toBe("hi_IN");
    expect(pickVoice("Your order arrives in 30 minutes", voices)?.name).toContain("Neerja");
  });
  it("falls back to what is installed", () => {
    expect(pickVoice("Aapka order", voices.slice(0, 2))?.name).toBe("Microsoft Heera");
    expect(pickVoice("Your order", voices.slice(0, 1))?.lang).toBe("en-US");
    expect(pickVoice("Your order", [])).toBeUndefined();
  });
  it("reads large amounts correctly", () => expect(spoken("Total ₹1,240 · 30 minutes")).toBe("Total 1,240 rupees, 30 minutes"));
});

describe("recording", () => {
  const play = (loudness: number[]) => {
    const pause = pauseDetector();
    const ended = loudness.findIndex((l) => pause.hear(l, 100));
    return { seconds: (ended + 1) / 10, spoke: pause.spoke };
  };
  const quiet = (n: number) => Array<number>(n).fill(0.001);
  const loud = (n: number) => Array<number>(n).fill(0.1);

  it("ends after the speaker stops, not at a short pause", () => {
    expect(play([...quiet(10), ...loud(10), ...quiet(10), ...loud(10), ...quiet(50)])).toEqual({ seconds: 5.8, spoke: true });
  });
  it("gives up when nobody speaks, and never runs for long", () => {
    expect(play(quiet(200))).toEqual({ seconds: 8, spoke: false });
    expect(play(loud(300)).seconds).toBe(20);
  });
});
