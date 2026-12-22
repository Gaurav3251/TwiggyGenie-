import { and, eq } from "drizzle-orm";
import type { CartView } from "../../shared/types.js";
import { db } from "../db/index.js";
import { cartItems, dishes, restaurants } from "../db/schema.js";
import { etaMinutes } from "../domain/delivery.js";
import { AppError } from "../errors.js";
import type { User } from "./auth.js";
import { dishProblem, findDish, isOpen, type Extra } from "./catalog.js";

const MAX_QUANTITY = 50;

export async function cartRows(userId: number, tx: Pick<ReturnType<typeof db>, "select"> = db()) {
  return tx
    .select({ quantity: cartItems.quantity, dish: dishes, restaurant: restaurants })
    .from(cartItems)
    .innerJoin(dishes, eq(dishes.id, cartItems.dishId))
    .innerJoin(restaurants, eq(restaurants.id, dishes.restaurantId))
    .where(eq(cartItems.userId, userId))
    .orderBy(dishes.id);
}

export function toCartView(user: User, rows: Awaited<ReturnType<typeof cartRows>>): CartView {
  const items = rows.map(({ quantity, dish }) => ({
    dishId: dish.id, name: dish.name, quantity, price: dish.price, lineTotal: dish.price * quantity,
  }));
  const total = items.reduce((sum, i) => sum + i.lineTotal, 0);
  const restaurant = rows[0]?.restaurant;
  const warnings: string[] = [];
  if (user.budget && total > user.budget) warnings.push(`Total ₹${total} is above your usual budget of ₹${user.budget}`);
  return {
    restaurantId: restaurant?.id ?? null,
    restaurantName: restaurant?.name ?? null,
    items,
    total,
    etaMinutes: restaurant ? etaMinutes(Math.max(...rows.map((r) => r.dish.prepMinutes)), restaurant, user) : null,
    warnings,
  };
}

export const viewCart = async (user: User) => toCartView(user, await cartRows(user.id));

export interface AddInput extends Extra {
  dishId: string;
  quantity: number;
  /** "add" increases the quantity, "set" replaces it. Setting 0 removes the dish. */
  mode: "add" | "set";
  replaceCart?: boolean;
}

export async function addToCart(user: User, input: AddInput): Promise<CartView> {
  const { dish, restaurant } = await findDish(input.dishId);
  const rows = await cartRows(user.id);
  const current = rows.find((r) => r.dish.id === dish.id)?.quantity ?? 0;
  const quantity = input.mode === "set" ? input.quantity : current + input.quantity;
  const mine = and(eq(cartItems.userId, user.id), eq(cartItems.dishId, dish.id));

  if (quantity <= 0) {
    await db().delete(cartItems).where(mine);
    return viewCart(user);
  }
  if (quantity > MAX_QUANTITY) throw new AppError("too_many", `At most ${MAX_QUANTITY} of one dish per order`);
  if (restaurant.city !== user.city) throw new AppError("wrong_city", `${restaurant.name} does not deliver to ${user.city}`);
  if (!isOpen(restaurant)) throw new AppError("restaurant_closed", `${restaurant.name} is closed and cannot take orders`, 409);
  const problem = dishProblem(user, dish, input);
  if (problem) throw new AppError("unsafe_dish", `${problem}. It was not added.`, 422);

  const other = rows.find((r) => r.restaurant.id !== restaurant.id);
  if (other && !input.replaceCart)
    throw new AppError(
      "different_restaurant",
      `The cart has items from ${other.restaurant.name}. Ask the user, then retry with replace_cart=true to start over.`,
      409,
    );

  await db().transaction(async (tx) => {
    if (other) await tx.delete(cartItems).where(eq(cartItems.userId, user.id));
    await tx
      .insert(cartItems)
      .values({ userId: user.id, dishId: dish.id, quantity })
      .onConflictDoUpdate({ target: [cartItems.userId, cartItems.dishId], set: { quantity } });
  });
  return viewCart(user);
}
