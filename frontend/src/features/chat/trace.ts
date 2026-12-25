import type { ToolStep } from "./types";

type Bag = Record<string, unknown>;

const bag = (value: unknown): Bag => (value && typeof value === "object" ? (value as Bag) : {});

function searched(a: Bag): string {
  const what = a.query ? `“${a.query}”` : a.cuisine ? `${a.cuisine} food` : "nearby food";
  const filters = [
    a.max_price && `under ₹${a.max_price}`,
    a.max_eta_minutes && `within ${a.max_eta_minutes} min`,
    Number(a.min_spice) >= 3 && "spicy",
    a.max_spice !== undefined && Number(a.max_spice) <= 2 && "mild",
    a.min_rating && `rated ${a.min_rating}+`,
    (a.veg_only || a.diet === "veg") && "vegetarian",
    a.diet === "jain" && "Jain",
    Array.isArray(a.exclude_allergens) && a.exclude_allergens.length > 0 && `no ${a.exclude_allergens.join(", ").replaceAll("_", " ")}`,
  ].filter(Boolean);
  return [`Searched ${what}`, ...filters].join(", ");
}

/** A tool call in plain words: what was done, and what came of it. */
export function describe({ name, args, ok, result }: ToolStep): { label: string; outcome: string } {
  const a = bag(args);
  const r = bag(result);
  const items = Array.isArray(r.items) ? r.items.length : 0;
  const labels: Record<string, (() => string) | undefined> = {
    search_restaurants: () => searched(a),
    get_menu: () => (r.name ? `Read the menu of ${r.name}` : "Read a menu"),
    add_to_cart: () => (a.quantity === 0 ? "Removed a dish from the cart" : "Updated the cart"),
    view_cart: () => "Checked the cart",
    preview_order: () => "Checked the order and its safety rules",
    place_order: () => "Placed the order",
    track_order: () => "Checked the order status",
    cancel_order: () => "Asked to cancel the order",
  };
  const label = labels[name]?.() ?? name;
  if (ok === undefined) return { label, outcome: "working" };
  if (!ok) return { label, outcome: String(bag(r.error).message ?? "did not work") };
  const places = Number(r.total_restaurants);
  const outcome =
    name === "search_restaurants"
      ? places
        ? `${places} ${places === 1 ? "place" : "places"} found`
        : "nothing matched"
      : name === "add_to_cart" || name === "view_cart"
        ? items
          ? `${items} ${items === 1 ? "dish" : "dishes"}, ₹${r.total}`
          : "cart is empty"
        : name === "get_menu" && Array.isArray(r.dishes)
          ? `${r.dishes.length} dishes you can eat`
          : "";
  return { label, outcome };
}
