import { expect, it } from "vitest";
import { NO_FILTERS, toQuery } from "./api/explore";

it("sends only the filters that are set", () => {
  expect(toQuery(NO_FILTERS)).toBe("limit=30");
  expect(toQuery({ ...NO_FILTERS, query: " dosa ", maxPrice: "300", spicy: true })).toBe("limit=30&query=dosa&max_price=300&min_spice=3");
});
