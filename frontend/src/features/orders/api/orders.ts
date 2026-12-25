import { api, stream } from "@/lib/api";

export const STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;

export interface OrderView {
  orderId: string;
  restaurantName: string;
  status: (typeof STEPS)[number] | "CANCELLED";
  items: { dishId: string; name: string; quantity: number; lineTotal: number }[];
  total: number;
  address: string;
  placedAt: string;
  etaMinutes: number;
}

export interface UsualView {
  restaurantId: string;
  restaurantName: string;
  items: { dishId: string; name: string; quantity: number }[];
  times: number;
}

export const isFinished = (o: OrderView) => o.status === "DELIVERED" || o.status === "CANCELLED";
export const fetchOrders = () => api<OrderView[]>("/orders");
export const fetchOrder = (id: string) => api<OrderView>(`/orders/${id}`);
export const fetchUsual = () => api<UsualView[]>("/orders/usual");
export const cancelOrder = (id: string) => api<OrderView>(`/orders/${id}/cancel`, undefined, "POST");
export const watchOrder = (id: string, signal: AbortSignal, onOrder: (o: OrderView) => void) =>
  stream(`/orders/${id}/stream`, { signal }, onOrder);
