import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Footer } from "@/components/Footer";
import { GenieLoader } from "@/components/GenieLoader";
import { MessageList } from "@/features/chat/components/MessageList";
import { fromUser, toPayload } from "@/features/profile/form";
import type { User } from "@/types";
import { LoginPage } from "./LoginPage";
import { ProfilePage } from "./ProfilePage";

const user: User = {
  id: 1,
  email: "demo-veg@example.com",
  diet: "veg",
  allergens: ["peanut"],
  city: "Bengaluru",
  budget: 500,
  address: "MG Road, Bengaluru",
  area: "MG Road",
  lat: 12.97,
  lng: 77.6,
};

describe("screens", () => {
  it("login offers email, password, sign-up and the three demo accounts", () => {
    const html = renderToStaticMarkup(<LoginPage onLogin={() => {}} />);
    for (const text of ['type="email"', 'type="password"', "Create an account", "Vegetarian", "Jain", "Non-veg"])
      expect(html).toContain(text);
  });

  it("profile shows the saved values and the MCP address", () => {
    vi.stubGlobal("location", { origin: "https://example.test" });
    const html = renderToStaticMarkup(<ProfilePage user={user} onSave={() => {}} onLogoutEverywhere={() => {}} />);
    expect(html).toContain('value="500"');
    expect(html).toMatch(/aria-pressed="true">peanut/);
    expect(html).toContain("https://example.test/mcp");
    vi.unstubAllGlobals();
  });

  it("chat shows a welcome at first, then messages, steps and orders", () => {
    const list = (items: Parameters<typeof MessageList>[0]["items"]) =>
      renderToStaticMarkup(<MessageList items={items} busy={false} welcome="Welcome" renderOrder={(id) => `Order ${id}`} />);
    expect(list([])).toContain("Welcome");
    const html = list([
      { id: "1", kind: "user", text: "chicken biryani" },
      { id: "2", kind: "tool", name: "search_restaurants", args: { query: "biryani" }, ok: true, result: { total_restaurants: 4 } },
      { id: "3", kind: "genie", text: "**Dum Biryani** <b>" },
      { id: "4", kind: "order", orderId: "ORD-1" },
    ]);
    for (const text of ["chicken biryani", "4 places found", "<strong>Dum Biryani</strong> &lt;b&gt;", "Order ORD-1"]) expect(html).toContain(text);
  });

  it("credits the developer, and says what is loading", () => {
    const footer = renderToStaticMarkup(<Footer />);
    for (const text of [`© ${new Date().getFullYear()} Twiggy Genie`, 'href="https://github.com/Gaurav3251"', "GauravDT"]) expect(footer).toContain(text);
    expect(renderToStaticMarkup(<GenieLoader text="Opening the menu" />)).toMatch(/role="status".*Opening the menu/);
  });

  it("turns a saved profile into a form and back", () => {
    const form = fromUser(user);
    expect(form).toMatchObject({ area: "MG Road", street: "", budget: "500" });
    expect(toPayload(form)).toMatchObject({ budget: 500, address: null });
    expect(toPayload({ ...form, budget: "" }).budget).toBeNull();
    const address = toPayload({ ...form, street: "Flat 4, Rose Villa" }).address!;
    expect(address).toBe("Flat 4, Rose Villa, MG Road, Bengaluru");
    expect(fromUser({ ...user, address }).street).toBe("Flat 4, Rose Villa");
  });
});
