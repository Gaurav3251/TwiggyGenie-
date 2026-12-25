import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CartView } from "../api/cart";
import { CartSummary, Checkout } from "./CartPanel";

const cart: CartView = {
  restaurantId: "R001",
  restaurantName: "Dosa Junction",
  items: [{ dishId: "D0001", name: "Masala Dosa", quantity: 2, price: 120, lineTotal: 240 }],
  total: 240,
  etaMinutes: 30,
  problem: null,
  warnings: ["Above your usual budget"],
};

const render = (value: CartView | null, error = "") =>
  renderToStaticMarkup(<CartSummary cart={value} error={error} onChange={() => {}} onClear={() => {}} onCheckout={() => {}} />);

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

  it("explains a cart that cannot be ordered, without a delivery time", () => {
    const html = render({ ...cart, etaMinutes: null, problem: "Dosa Junction delivers in Pune, not Delhi" });
    expect(html).toContain("delivers in Pune, not Delhi");
    expect(html).toContain("Clear cart");
    expect(html).toMatch(/disabled=""[^>]*>Review order/);
    expect(html).not.toContain("min</p>");
    expect(render(cart)).not.toContain("Clear cart");
  });

  it("shows errors as an alert", () => {
    expect(render(cart, "Restaurant is closed")).toContain('role="alert"');
  });

  it("reviews the address, time and total before ordering", () => {
    const preview = { confirmation_id: "c", cart, delivery_address: "MG Road, Bengaluru", requires_large_order_confirmation: false };
    const html = renderToStaticMarkup(<Checkout preview={preview} busy={false} onBack={() => {}} onPlace={() => {}} />);
    for (const text of ["MG Road, Bengaluru", "about 30 minutes", "₹240", "Place order"]) expect(html).toContain(text);
  });
});
