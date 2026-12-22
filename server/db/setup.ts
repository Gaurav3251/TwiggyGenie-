/** Creates the tables and loads the dataset. Safe to run again. */
import { readFileSync } from "node:fs";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import { sql } from "drizzle-orm";
import { AppError } from "../errors.js";
import { createUser } from "../services/auth.js";
import { closeDb, database } from "./index.js";
import { dishes, restaurants } from "./schema.js";

const read = (file: string) =>
  JSON.parse(readFileSync(new URL(`../../dataset/twiggy_genie_v1/${file}`, import.meta.url), "utf8"));

const { db, pool } = database();
await migrate(db, { migrationsFolder: "server/db/migrations" });
await new PostgresSaver(pool).setup();

const restaurantRows = read("restaurants.json").map((r: any) => ({
  id: r.id, name: r.name, city: r.city, cuisine: r.cuisine, description: r.description,
  lat: r.lat, lng: r.lng, rating: r.rating, openHours: r.open_hours, isOpen: r.is_open, priceBand: r.price_band,
}));
await db.insert(restaurants).values(restaurantRows).onConflictDoNothing();

const dishRows = read("dishes.json").map((d: any) => ({
  id: d.id, restaurantId: d.restaurant_id, name: d.name, vegType: d.veg_type, jainFriendly: d.jain_friendly,
  spiceLevel: d.spice_level, allergens: d.allergens, price: d.price, prepMinutes: d.prep_minutes, rating: d.rating,
}));
for (let i = 0; i < dishRows.length; i += 500) {
  await db.insert(dishes).values(dishRows.slice(i, i + 500)).onConflictDoNothing();
}

// Public demo logins, listed in the README.
const demos = [
  { email: "demo-veg@twiggy.test", profile: { diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 } },
  { email: "demo-jain@twiggy.test", profile: { diet: "jain", allergens: [], city: "Mumbai", budget: 600 } },
  { email: "demo-nonveg@twiggy.test", profile: { diet: "nonveg", allergens: [], city: "Hyderabad", budget: 800 } },
] as const;
for (const { email, profile } of demos) {
  try {
    await createUser(email, "twiggy-demo-123", { ...profile, allergens: [...profile.allergens] });
  } catch (err) {
    if (!(err instanceof AppError) || err.code !== "email_taken") throw err;
  }
}

const { rows } = await db.execute(sql`select (select count(*) from restaurants) r, (select count(*) from dishes) d`);
console.log(`Database ready: ${rows[0].r} restaurants, ${rows[0].d} dishes`);
await closeDb();
