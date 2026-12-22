import { eq } from "drizzle-orm";
import { z } from "zod";
import { ALLERGENS, DIETS, type Allergen, type Diet } from "../../shared/types.js";
import { config } from "../config.js";
import { db } from "../db/index.js";
import { dishes, restaurants } from "../db/schema.js";
import { etaMinutes, isWithinHours } from "../domain/delivery.js";
import { violation } from "../domain/food.js";
import { AppError } from "../errors.js";
import type { User } from "./auth.js";

export type Restaurant = typeof restaurants.$inferSelect;
export type Dish = typeof dishes.$inferSelect;

/** Extra restrictions for one request, on top of the profile. They can only make rules stricter. */
export interface Extra {
  diet?: Diet;
  excludeAllergens?: Allergen[];
}

export const isOpen = (r: Restaurant) => r.isOpen && (!config.enforceOpenHours || isWithinHours(r.openHours));

export function dishProblem(user: User, dish: Dish, extra: Extra = {}): string | null {
  return (
    violation(user, dish) ??
    violation({ diet: extra.diet ?? user.diet, allergens: extra.excludeAllergens ?? [] }, dish)
  );
}

// The catalogue only changes when re-seeded, so each instance keeps it in memory for a minute.
let cache: { at: number; restaurants: Map<string, Restaurant>; dishes: Map<string, Dish[]> } | undefined;

export async function catalogue() {
  if (cache && Date.now() - cache.at < 60_000) return cache;
  const [rs, ds] = await Promise.all([db().select().from(restaurants), db().select().from(dishes)]);
  const byRestaurant = new Map<string, Dish[]>(rs.map((r) => [r.id, []]));
  for (const d of ds) byRestaurant.get(d.restaurantId)!.push(d);
  return (cache = { at: Date.now(), restaurants: new Map(rs.map((r) => [r.id, r])), dishes: byRestaurant });
}

export async function findDish(dishId: string): Promise<{ dish: Dish; restaurant: Restaurant }> {
  const [row] = await db()
    .select({ dish: dishes, restaurant: restaurants })
    .from(dishes)
    .innerJoin(restaurants, eq(restaurants.id, dishes.restaurantId))
    .where(eq(dishes.id, dishId));
  if (!row) throw new AppError("unknown_dish", `No dish with id ${dishId}`, 404);
  return row;
}

export const searchSchema = z.object({
  query: z.string().max(80).optional().describe("Dish, food or restaurant name words, e.g. 'biryani'"),
  cuisine: z.string().max(40).optional().describe("Biryani, Chinese, Desserts, Healthy, North Indian, Seafood, South Indian or Street Food"),
  veg_only: z.boolean().optional(),
  min_spice: z.number().int().min(0).max(5).optional().describe("3 or more means spicy"),
  max_price: z.number().positive().optional().describe("Highest price of one dish, in rupees"),
  min_rating: z.number().min(0).max(5).optional().describe("Restaurant rating"),
  max_eta_minutes: z.number().positive().optional().describe("Delivery time limit"),
  diet: z.enum(DIETS).optional(),
  exclude_allergens: z.array(z.enum(ALLERGENS)).optional(),
});
export type SearchInput = z.infer<typeof searchSchema>;

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

export async function search(user: User, input: SearchInput) {
  const { restaurants: rs, dishes: ds } = await catalogue();
  const terms = words(input.query ?? "");
  const extra = { diet: input.diet, excludeAllergens: input.exclude_allergens };
  let unsafe = 0;
  const results = [];
  for (const r of rs.values()) {
    if (r.city !== user.city || !isOpen(r)) continue;
    if (input.cuisine && r.cuisine.toLowerCase() !== input.cuisine.toLowerCase()) continue;
    if (input.min_rating && r.rating < input.min_rating) continue;
    const matches = [];
    for (const d of ds.get(r.id)!) {
      const haystack = `${d.name} ${r.cuisine} ${r.name}`.toLowerCase();
      if (!terms.every((t) => haystack.includes(t))) continue;
      if (input.veg_only && d.vegType !== "veg") continue;
      if (input.min_spice !== undefined && d.spiceLevel < input.min_spice) continue;
      if (input.max_price && d.price > input.max_price) continue;
      const eta = etaMinutes(d.prepMinutes, r, user);
      if (input.max_eta_minutes && eta > input.max_eta_minutes) continue;
      if (dishProblem(user, d, extra)) {
        unsafe++;
        continue;
      }
      matches.push({ d, eta });
    }
    if (!matches.length) continue;
    matches.sort((a, b) => b.d.rating - a.d.rating || a.d.price - b.d.price);
    // Portion variants ("Combo", "Large") of one dish would crowd out the other choices.
    const distinct = [...new Map(matches.toReversed().map((m) => [m.d.name.replace(/ \(.*\)$/, ""), m])).values()].toReversed();
    results.push({
      restaurant_id: r.id,
      name: r.name,
      cuisine: r.cuisine,
      rating: r.rating,
      eta_minutes: Math.max(...distinct.slice(0, 3).map((m) => m.eta)),
      dishes: distinct.slice(0, 3).map(({ d }) => dishSummary(d)),
    });
  }
  results.sort((a, b) => b.rating - a.rating || a.eta_minutes - b.eta_minutes);
  return {
    results: results.slice(0, 5),
    total_restaurants: results.length,
    note: results.length
      ? undefined
      : unsafe
        ? `Nothing safe: ${unsafe} matching dishes break the diet or allergy rules. Suggest a different dish or cuisine.`
        : `No open restaurant in ${user.city} matches. Relax a filter or suggest something else.`,
  };
}

export const dishSummary = (d: Dish) => ({
  dish_id: d.id,
  name: d.name,
  price: d.price,
  veg_type: d.vegType,
  spice_level: d.spiceLevel,
  allergens: d.allergens,
});

/** Only safe dishes are returned. The restaurant description is deliberately left out. */
export async function menu(user: User, restaurantId: string, extra: Extra = {}) {
  const { restaurants: rs, dishes: ds } = await catalogue();
  const r = rs.get(restaurantId);
  if (!r) throw new AppError("unknown_restaurant", `No restaurant with id ${restaurantId}`, 404);
  const all = ds.get(r.id)!;
  const safe = all.filter((d) => !dishProblem(user, d, extra));
  return {
    restaurant_id: r.id,
    name: r.name,
    city: r.city,
    cuisine: r.cuisine,
    rating: r.rating,
    open: isOpen(r),
    delivers_to_you: r.city === user.city,
    dishes: safe.map(dishSummary),
    hidden_unsafe_dishes: all.length - safe.length,
  };
}
