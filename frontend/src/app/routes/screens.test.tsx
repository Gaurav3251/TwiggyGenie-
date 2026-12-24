import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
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
    expect(html).toMatch(/checked=""\/>peanut/);
    expect(html).toContain("https://example.test/mcp");
    vi.unstubAllGlobals();
  });

  it("chat shows examples at first, then messages and tool calls", () => {
    const list = (items: Parameters<typeof MessageList>[0]["items"]) =>
      renderToStaticMarkup(<MessageList items={items} busy={false} onExample={() => {}} />);
    expect(list([])).toContain("Tell me what you feel like eating");
    const html = list([
      { id: "1", kind: "user", text: "chicken biryani" },
      { id: "2", kind: "tool", name: "search_restaurants", args: {}, ok: true, result: {} },
    ]);
    expect(html).toContain("chicken biryani");
    expect(html).toContain("search_restaurants");
  });

  it("turns a saved profile into a form and back", () => {
    const form = fromUser(user);
    expect(form).toMatchObject({ area: "MG Road", budget: "500" });
    expect(toPayload(form).budget).toBe(500);
    expect(toPayload({ ...form, budget: "" }).budget).toBeNull();
  });
});
