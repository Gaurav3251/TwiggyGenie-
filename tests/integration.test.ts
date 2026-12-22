/** Runs when TEST_DATABASE_URL points at a seeded database. The LLM is scripted, so no key is needed. */
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { AIMessage } from "@langchain/core/messages";
import { MemorySaver } from "@langchain/langgraph";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildGraph } from "../server/agent/graph.js";
import type { Model } from "../server/agent/models.js";
import { runTurn } from "../server/agent/run.js";
import { connectHttp, type Toolbox } from "../server/agent/toolbox.js";
import { createApp } from "../server/app.js";
import { closeDb } from "../server/db/index.js";
import type { ChatEvent, Profile } from "../shared/types.js";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

describe.skipIf(!url)("API, MCP and agent", () => {
  let server: Server;
  let base: string;

  beforeAll(async () => {
    server = createApp().listen(0);
    await new Promise((r) => server.once("listening", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    server?.close();
    await closeDb();
  });

  async function newUser(profile: Record<string, unknown>) {
    const res = await fetch(`${base}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profile),
    });
    const { token } = (await res.json()) as { token: string };
    const me = (await (await fetch(`${base}/api/me`, { headers: { Authorization: `Bearer ${token}` } })).json()) as Profile;
    return { token, profile: me, box: await connectHttp(`${base}/mcp`, token) };
  }

  const firstDish = async (box: Toolbox, args: Record<string, unknown> = {}) =>
    (await box.call("search_restaurants", args)).data.results[0].dishes[0] as { dish_id: string; price: number };

  it("rejects /mcp without a token", async () => {
    const res = await fetch(`${base}/mcp`, { method: "POST" });
    expect(res.status).toBe(401);
  });

  it("exposes exactly the required tools", async () => {
    const { box } = await newUser({ diet: "veg", allergens: [], city: "Pune" });
    expect(box.specs.map((s) => s.name).sort()).toEqual(
      ["add_to_cart", "cancel_order", "get_menu", "place_order", "preview_order", "search_restaurants", "track_order", "view_cart"],
    );
  });

  it("filters restaurants over REST", async () => {
    const { token } = await newUser({ diet: "veg", allergens: [], city: "Bengaluru" });
    const res = await fetch(`${base}/api/restaurants?max_price=300&min_rating=4&veg_only=true&max_eta_minutes=60`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const { results } = (await res.json()) as { results: { rating: number; eta_minutes: number; dishes: { price: number }[] }[] };
    expect(results.length).toBeGreaterThan(0);
    for (const r of results) {
      expect(r.rating).toBeGreaterThanOrEqual(4);
      expect(r.eta_minutes).toBeLessThanOrEqual(60);
      expect(r.dishes.every((d) => d.price <= 300)).toBe(true);
    }
  });

  it("orders once with a valid confirmation id, and never without one", async () => {
    const { box } = await newUser({ diet: "veg", allergens: ["peanut"], city: "Bengaluru" });
    const dish = await firstDish(box);
    await box.call("add_to_cart", { dish_id: dish.dish_id });
    expect((await box.call("place_order", { confirmation_id: "made-up" })).data.error.code).toBe("invalid_confirmation");

    const stale = (await box.call("preview_order", {})).data.confirmation_id;
    await box.call("add_to_cart", { dish_id: dish.dish_id });
    expect((await box.call("place_order", { confirmation_id: stale })).data.error.code).toBe("cart_changed");

    const id = (await box.call("preview_order", {})).data.confirmation_id;
    const other = await newUser({ diet: "veg", allergens: [], city: "Bengaluru" });
    expect((await other.box.call("place_order", { confirmation_id: id })).ok).toBe(false);

    const placed = await box.call("place_order", { confirmation_id: id });
    expect(placed.data.status).toBe("PLACED");
    expect((await box.call("place_order", { confirmation_id: id })).data.error.code).toBe("invalid_confirmation");
    expect((await other.box.call("track_order", { order_id: placed.data.orderId })).data.error.code).toBe("no_order");
    expect((await box.call("cancel_order", { order_id: placed.data.orderId })).data.status).toBe("CANCELLED");
  });

  it("never adds an allergen or off-diet dish", async () => {
    const meat = await newUser({ diet: "nonveg", allergens: [], city: "Chennai" });
    const chicken = await firstDish(meat.box, { query: "chicken" });
    const prawn = await firstDish(meat.box, { query: "prawn" });
    const veg = await newUser({ diet: "veg", allergens: ["shellfish"], city: "Chennai" });
    expect((await veg.box.call("add_to_cart", { dish_id: chicken.dish_id })).data.error.code).toBe("unsafe_dish");
    expect((await veg.box.call("add_to_cart", { dish_id: prawn.dish_id })).data.error.code).toBe("unsafe_dish");
    expect((await veg.box.call("search_restaurants", { query: "prawn" })).data.results).toEqual([]);
  });

  it("asks for an explicit flag above ₹2000", async () => {
    const { box } = await newUser({ diet: "veg", allergens: [], city: "Mumbai" });
    const dish = await firstDish(box);
    await box.call("add_to_cart", { dish_id: dish.dish_id, quantity: 30 });
    const preview = (await box.call("preview_order", {})).data;
    expect(preview.requires_large_order_confirmation).toBe(true);
    expect((await box.call("place_order", { confirmation_id: preview.confirmation_id })).data.error.code).toBe("large_order");
    expect((await box.call("place_order", { confirmation_id: preview.confirmation_id, confirm_large_order: true })).ok).toBe(true);
  });

  /** A model that searches, adds the first result, previews, and also tries to order by itself. */
  const scripted: Model = async (messages, tools) => {
    expect(tools.map((t) => t.name)).not.toContain("place_order");
    const last = messages.at(-1)!;
    const call = (name: string, args: object) =>
      new AIMessage({ content: "", tool_calls: [{ id: crypto.randomUUID(), name, args: args as Record<string, unknown> }] });
    if (last.type === "human") return call("search_restaurants", {});
    const data = JSON.parse(last.content as string);
    if (data.results) return call("add_to_cart", { dish_id: data.results[0].dishes[0].dish_id, quantity: 30 });
    if (data.items) return call("preview_order", {});
    return new AIMessage("done");
  };

  it("agent previews, waits for yes, and asks twice above ₹2000", async () => {
    const { box, profile } = await newUser({ diet: "veg", allergens: [], city: "Delhi" });
    const graph = buildGraph({ model: scripted, checkpointer: new MemorySaver() });
    const events: ChatEvent[] = [];
    const say = (m: string) => runTurn(graph, "t1", m, { toolbox: box, profile, emit: (e) => events.push(e) });
    const orders = () => events.filter((e) => e.type === "order_placed").length;

    await say("order food");
    expect(events.some((e) => e.type === "awaiting_confirmation")).toBe(true);
    await say("yes");
    expect(orders()).toBe(0);
    await say("yes");
    expect(orders()).toBe(1);
    await say("track my order");
    expect(events.at(-1)).toMatchObject({ type: "message" });
  });

  it("agent keeps a stated diet and allergy for later messages", async () => {
    const { box, profile } = await newUser({ diet: "nonveg", allergens: [], city: "Delhi" });
    const seen: unknown[] = [];
    const spy: Toolbox = { ...box, call: (name, args) => (name === "search_restaurants" && seen.push(args), box.call(name, args)) };
    const search: Model = async (messages) =>
      messages.at(-1)!.type === "human"
        ? new AIMessage({ content: "", tool_calls: [{ id: crypto.randomUUID(), name: "search_restaurants", args: {} }] })
        : new AIMessage("here");
    const graph = buildGraph({ model: search, checkpointer: new MemorySaver() });
    const say = (m: string) => runTurn(graph, "t3", m, { toolbox: spy, profile, emit: () => {} });
    await say("I am vegetarian, no peanuts");
    await say("show me dinner");
    expect(seen.at(-1)).toMatchObject({ diet: "veg", exclude_allergens: ["peanut"] });
  });

  it("agent does not order on anything but yes", async () => {
    const { box, profile } = await newUser({ diet: "veg", allergens: [], city: "Delhi" });
    const graph = buildGraph({ model: scripted, checkpointer: new MemorySaver() });
    const events: ChatEvent[] = [];
    const say = (m: string) => runTurn(graph, "t2", m, { toolbox: box, profile, emit: (e) => events.push(e) });
    await say("order food");
    await say("no");
    await say("yes");
    expect(events.some((e) => e.type === "order_placed")).toBe(false);
  });
});
