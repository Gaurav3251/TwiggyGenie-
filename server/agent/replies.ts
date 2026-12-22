/** Fixed replies and intent checks done in code, to keep safety predictable and save LLM calls. */
import { LARGE_ORDER_LIMIT, type CartView, type OrderView } from "../../shared/types.js";

const clean = (s: string) => s.trim().toLowerCase().replace(/[.!,]+/g, " ").replace(/\s+/g, " ").trim();

const YES = /^(yes|yep|yeah|y|ok|okay|sure|confirm|confirmed|haan|haan ji|ha|go ahead|do it|place it|place order|place the order)( (please|confirm|go ahead|place it|place order|place the order))?$/;
const NO = /^(no|nope|nahi|cancel|stop|not now|don'?t|no thanks|no thank you|don'?t order)$/;

/** Only a plain yes counts. "yes but make it two" is an edit, not a yes. */
export const isYes = (text: string) => YES.test(clean(text));
export const isNo = (text: string) => NO.test(clean(text));
export const isTrackRequest = (text: string) =>
  /^(track( my)?( (order|food))?|where(s| is|'s) my (order|food)|(my )?order status)\??$/.test(clean(text));
export const wantsCancelOrder = (text: string) => /\bcancel\b.*\border\b|\border\b.*\bcancel\b/i.test(text);
export const isMakeItN = (text: string) => /^make (it|that) (\d+|one|two|three|four|five)( please)?$/.test(clean(text));

const cartLines = (cart: CartView) => cart.items.map((i) => `• ${i.quantity} × ${i.name} — ₹${i.lineTotal}`).join("\n");

export function previewReply(p: { cart: CartView; delivery_address: string; requires_large_order_confirmation: boolean }) {
  return [
    `Here is your order from ${p.cart.restaurantName}:`,
    cartLines(p.cart),
    `Total: ₹${p.cart.total} · about ${p.cart.etaMinutes} minutes to ${p.delivery_address}`,
    ...p.cart.warnings,
    p.requires_large_order_confirmation ? `This is above ₹${LARGE_ORDER_LIMIT}, so I will ask you twice.` : "",
    `Reply "yes" to place it, "no" to hold, or tell me what to change.`,
  ]
    .filter(Boolean)
    .join("\n");
}

export const largeOrderReply = (total: number) =>
  `Just to be sure: this order is ₹${total}, above ₹${LARGE_ORDER_LIMIT}. Reply "yes" once more to place it.`;

export const orderReply = (o: OrderView) =>
  `Order ${o.orderId} placed with ${o.restaurantName}: ₹${o.total}, arriving in about ${o.etaMinutes} minutes.`;

export const statusReply = (o: OrderView) =>
  `Order ${o.orderId} from ${o.restaurantName} is ${o.status.replaceAll("_", " ").toLowerCase()} (₹${o.total}).`;
