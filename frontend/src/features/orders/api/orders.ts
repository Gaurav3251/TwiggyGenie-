import { api, stream } from "@/lib/api";

export const STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;

export interface OrderView {
  orderId: string;
  restaurantName: string;
  status: (typeof STEPS)[number] | "CANCELLED";
  total: number;
}

export const fetchOrders = () => api<OrderView[]>("/orders");
export const cancelOrder = (id: string) => api<OrderView>(`/orders/${id}/cancel`, undefined, "POST");
export const watchOrder = (id: string, signal: AbortSignal, onOrder: (o: OrderView) => void) =>
  stream(`/orders/${id}/stream`, { signal }, onOrder);
