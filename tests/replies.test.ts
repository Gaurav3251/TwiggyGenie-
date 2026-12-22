import { describe, expect, it } from "vitest";
import { isNo, isYes } from "../server/agent/replies.js";
import { statedAllergens, statedDiet } from "../server/domain/request.js";

describe("yes detection", () => {
  it.each(["yes", "Yes!", "yes, place it", "haan", "ok"])("accepts %s", (t) => expect(isYes(t)).toBe(true));
  it.each(["yes but make it two", "no", "maybe", "add one more"])("rejects %s", (t) => expect(isYes(t)).toBe(false));
  it("reads no", () => expect(isNo("No thanks")).toBe(true));
});

describe("restrictions stated in chat", () => {
  it.each([
    ["order something spicy, no peanuts", ["peanut"]],
    ["chinese food, I am allergic to soy", ["soy"]],
    ["a vegetarian dinner without dairy under 350", ["dairy"]],
    ["jain food, gluten free", ["gluten"]],
    ["I want prawn curry", []],
    ["paneer biryani please", []],
  ])("%s", (text, expected) => expect(statedAllergens(text)).toEqual(expected));
  it("reads the diet", () => {
    expect(statedDiet("I am vegetarian")).toBe("veg");
    expect(statedDiet("jain lunch")).toBe("jain");
    expect(statedDiet("chicken please")).toBeUndefined();
  });
});
