import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { LARGE_ORDER_LIMIT, type CartView, type OrderView } from "../../shared/types.js";
import { config } from "../config.js";
import { db } from "../db/index.js";
import { cartItems, confirmations, orders, restaurants, users } from "../db/schema.js";
import { canCancel, orderStatus } from "../domain/delivery.js";
import { AppError } from "../errors.js";
import type { User } from "./auth.js";
import { cartRows, toCartView } from "./cart.js";
import { dishProblem, isOpen, type Extra } from "./catalog.js";

type Rows = Awaited<ReturnType<typeof cartRows>>;

/** Everything that must hold before a cart can become an order. */
function checkCart(user: User, rows: Rows, extra: Extra = {}) {
  if (!rows.length) throw new AppError("empty_cart", "The cart is empty");
  const { restaurant } = rows[0];
  if (rows.some((r) => r.restaurant.id !== restaurant.id))
    throw new AppError("mixed_cart", "An order can only come from one restaurant", 409);
  if (restaurant.city !== user.city) throw new AppError("wrong_city", `${restaurant.name} does not deliver to ${user.city}`);
  if (!isOpen(restaurant)) throw new AppError("restaurant_closed", `${restaurant.name} is closed and cannot take orders`, 409);
  for (const { dish } of rows) {
    const problem = dishProblem(user, dish, extra);
    if (problem) throw new AppError("unsafe_dish", `${problem}. Remove it from the cart first.`, 422);
  }
}

/** Changes whenever the items, quantities, prices or address change. */
const fingerprint = (user: User, cart: CartView) =>
  createHash("sha256")
    .update(JSON.stringify([user.address, cart.items.map((i) => [i.dishId, i.quantity, i.price])]))
    .digest("hex");

export async function previewOrder(user: User, extra: Extra = {}) {
  const rows = await cartRows(user.id);
  checkCart(user, rows, extra);
  const cart = toCartView(user, rows);
  const id = randomUUID();
  const expiresAt = new Date(Date.now() + config.confirmationTtlSeconds * 1000);
  await db().insert(confirmations).values({ id, userId: user.id, cartHash: fingerprint(user, cart), total: cart.total, expiresAt });
  return {
    confirmation_id: id,
    expires_at: expiresAt.toISOString(),
    cart,
    delivery_address: user.address,
    requires_large_order_confirmation: cart.total > LARGE_ORDER_LIMIT,
  };
}

export async function placeOrder(user: User, confirmationId: string, confirmLargeOrder = false): Promise<OrderView> {
  return db().transaction(async (tx) => {
    // Locking the user row stops two calls from ordering the same cart at once.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, user.id)).for("update");
    const [confirmation] = await tx
      .select()
      .from(confirmations)
      .where(
        and(
          eq(confirmations.id, confirmationId),
          eq(confirmations.userId, user.id),
          isNull(confirmations.usedAt),
          gt(confirmations.expiresAt, new Date()),
        ),
      );
    if (!confirmation)
      throw new AppError("invalid_confirmation", "Unknown, expired or already used confirmation id. Call preview_order again.", 409);

    const rows = await cartRows(user.id, tx);
    checkCart(user, rows);
    const cart = toCartView(user, rows);
    if (fingerprint(user, cart) !== confirmation.cartHash)
      throw new AppError("cart_changed", "The cart changed after the preview. Call preview_order again.", 409);
    if (cart.total > LARGE_ORDER_LIMIT && !confirmLargeOrder)
      throw new AppError(
        "large_order",
        `This order is ₹${cart.total}, above ₹${LARGE_ORDER_LIMIT}. Ask the user again, then retry with confirm_large_order=true.`,
        409,
      );

    await tx.update(confirmations).set({ usedAt: new Date() }).where(eq(confirmations.id, confirmationId));
    const [order] = await tx
      .insert(orders)
      .values({
        id: `ORD-${randomBytes(5).toString("hex").toUpperCase()}`,
        userId: user.id,
        restaurantId: cart.restaurantId!,
        total: cart.total,
        address: user.address,
        etaMinutes: cart.etaMinutes!,
        items: cart.items,
      })
      .returning();
    await tx.delete(cartItems).where(eq(cartItems.userId, user.id));
    return view(order, cart.restaurantName!);
  });
}

function view(order: typeof orders.$inferSelect, restaurantName: string): OrderView {
  return {
    orderId: order.id,
    restaurantName,
    status: orderStatus(order.placedAt, order.cancelledAt, config.orderStepSeconds),
    items: order.items,
    total: order.total,
    address: order.address,
    placedAt: order.placedAt.toISOString(),
    etaMinutes: order.etaMinutes,
  };
}

async function find(userId: number, orderId?: string, limit = 1) {
  return db()
    .select({ order: orders, restaurantName: restaurants.name })
    .from(orders)
    .innerJoin(restaurants, eq(restaurants.id, orders.restaurantId))
    .where(and(eq(orders.userId, userId), orderId ? eq(orders.id, orderId) : undefined))
    .orderBy(desc(orders.placedAt))
    .limit(limit);
}

/** Without an id, the latest order. Another user's id looks the same as a missing one. */
export async function trackOrder(user: User, orderId?: string): Promise<OrderView> {
  const [row] = await find(user.id, orderId);
  if (!row) throw new AppError("no_order", orderId ? `No order ${orderId}` : "You have no orders yet", 404);
  return view(row.order, row.restaurantName);
}

export const listOrders = async (user: User) =>
  (await find(user.id, undefined, 20)).map((r) => view(r.order, r.restaurantName));

export async function cancelOrder(user: User, orderId: string): Promise<OrderView> {
  const current = await trackOrder(user, orderId);
  if (!canCancel(current.status))
    throw new AppError("cannot_cancel", `Order ${orderId} is ${current.status} and can no longer be cancelled`, 409);
  await db().update(orders).set({ cancelledAt: new Date() }).where(eq(orders.id, orderId));
  return trackOrder(user, orderId);
}
