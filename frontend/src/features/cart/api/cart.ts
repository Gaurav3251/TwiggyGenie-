import { api } from "@/lib/api";

export interface CartView {
  restaurantId: string | null;
  restaurantName: string | null;
  items: { dishId: string; name: string; quantity: number; price: number; lineTotal: number }[];
  total: number;
  etaMinutes: number | null;
  warnings: string[];
}

export const fetchCart = () => api<CartView>("/cart");
export const setQuantity = (dishId: string, quantity: number) =>
  api<CartView>("/cart/items", { dishId, quantity, mode: "set" });
