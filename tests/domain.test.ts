import { describe, expect, it } from "vitest";
import { canCancel, etaMinutes, isWithinHours, orderStatus } from "../server/domain/delivery.js";
import { dietAllows, violation } from "../server/domain/food.js";

const paneer = { name: "Paneer", vegType: "veg" as const, jainFriendly: false, allergens: ["dairy", "tree_nut"] };
const omelette = { name: "Omelette", vegType: "egg" as const, jainFriendly: false, allergens: ["egg"] };

describe("diet and allergens", () => {
  it("keeps non-veg and egg away from vegetarians", () => {
    expect(dietAllows("veg", omelette)).toBe(false);
    expect(dietAllows("eggetarian", omelette)).toBe(true);
  });
  it("requires jain_friendly for jain", () => expect(dietAllows("jain", paneer)).toBe(false));
  it("names the allergen", () =>
    expect(violation({ diet: "veg", allergens: ["tree_nut"] }, paneer)).toContain("tree_nut"));
  it("passes a safe dish", () => expect(violation({ diet: "veg", allergens: ["soy"] }, paneer)).toBeNull());
});

describe("delivery", () => {
  const here = { lat: 12.97, lng: 77.6 };
  it("adds travel to prep time", () => {
    expect(etaMinutes(15, here, here)).toBe(15);
    expect(etaMinutes(15, here, { lat: 13.02, lng: 77.6 })).toBeGreaterThan(30);
  });
  it("handles hours that cross midnight (IST)", () => {
    const at = (utc: string) => new Date(`2026-01-01T${utc}:00Z`);
    expect(isWithinHours("18:00-02:00", at("19:00"))).toBe(true); // 00:30 IST
    expect(isWithinHours("18:00-02:00", at("06:00"))).toBe(false); // 11:30 IST
    expect(isWithinHours("10:00-23:00", at("06:00"))).toBe(true);
  });
  it("moves through the lifecycle and stops at DELIVERED", () => {
    const t0 = new Date(0);
    const at = (s: number) => orderStatus(t0, null, 60, new Date(s * 1000));
    expect([0, 60, 120, 180, 240, 9999].map(at)).toEqual([
      "PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "DELIVERED",
    ]);
    expect(orderStatus(t0, new Date(1), 60)).toBe("CANCELLED");
    expect(canCancel("OUT_FOR_DELIVERY")).toBe(false);
  });
});
