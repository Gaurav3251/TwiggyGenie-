import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchCart, setQuantity } from "./cart";

function reply(body: unknown, status = 200) {
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("localStorage", { getItem: () => "test-token" });
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe("cart api", () => {
  it("sets a quantity as the logged-in user", async () => {
    const fetch = reply({ items: [] });
    await setQuantity("D0001", 3);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("/api/cart/items");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer test-token");
    expect(JSON.parse(init.body)).toEqual({ dishId: "D0001", quantity: 3, mode: "set" });
  });

  it("passes the server's message on when a request fails", async () => {
    reply({ error: { code: "restaurant_closed", message: "Dosa Junction is closed" } }, 409);
    await expect(fetchCart()).rejects.toThrow("Dosa Junction is closed");
  });
});
