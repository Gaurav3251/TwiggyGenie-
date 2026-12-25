import { api } from "@/lib/api";

export interface CartView {
  restaurantId: string | null;
  restaurantName: string | null;
  items: { dishId: string; name: string; quantity: number; price: number; lineTotal: number }[];
  total: number;
  etaMinutes: number | null;
  /** Why this cart cannot be ordered right now. */
  problem: string | null;
  warnings: string[];
}

export interface Preview {
  confirmation_id: string;
  cart: CartView;
  delivery_address: string;
  requires_large_order_confirmation: boolean;
}

export const fetchCart = () => api<CartView>("/cart");
export const setQuantity = (dishId: string, quantity: number) =>
  api<CartView>("/cart/items", { dishId, quantity, mode: "set" });
export const addDish = (dishId: string, quantity = 1, replaceCart = false) =>
  api<CartView>("/cart/items", { dishId, quantity, replaceCart });
export const previewOrder = () => api<Preview>("/orders/preview", undefined, "POST");
export const placeOrder = (confirmationId: string, confirmLargeOrder: boolean) =>
  api<{ orderId: string }>("/orders", { confirmationId, confirmLargeOrder });
