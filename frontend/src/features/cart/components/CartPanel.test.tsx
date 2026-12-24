import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CartView } from "../api/cart";
import { CartSummary } from "./CartPanel";

const cart: CartView = {
  restaurantId: "R001",
  restaurantName: "Dosa Junction",
  items: [{ dishId: "D0001", name: "Masala Dosa", quantity: 2, price: 120, lineTotal: 240 }],
  total: 240,
  etaMinutes: 30,
  warnings: ["Above your usual budget"],
};

const render = (value: CartView | null, error = "") =>
  renderToStaticMarkup(<CartSummary cart={value} error={error} onChange={() => {}} />);

describe("cart panel", () => {
  it("says when the cart is empty or not loaded yet", () => {
    expect(render(null)).toContain("Empty");
    expect(render({ ...cart, items: [] })).toContain("Empty");
  });

  it("shows the restaurant, items, total, warnings and quantity buttons", () => {
    const html = render(cart);
    for (const text of ["Dosa Junction", "about 30 min", "Masala Dosa", "Total ₹240", "Above your usual budget"])
      expect(html).toContain(text);
    expect(html).toContain('aria-label="One less Masala Dosa"');
    expect(html).toContain('aria-label="One more Masala Dosa"');
  });

  it("shows errors as an alert", () => {
    expect(render(cart, "Restaurant is closed")).toContain('role="alert"');
  });
});
