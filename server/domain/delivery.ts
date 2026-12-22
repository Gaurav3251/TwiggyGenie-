import type { OrderStatus } from "../../shared/types.js";

type Point = { lat: number; lng: number };

const ROAD_FACTOR = 1.3; // roads are longer than a straight line
const SPEED_KMPH = 20;

export function distanceKm(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function etaMinutes(prepMinutes: number, from: Point, to: Point): number {
  return Math.round(prepMinutes + ((distanceKm(from, to) * ROAD_FACTOR) / SPEED_KMPH) * 60);
}

/** open_hours looks like "18:00-02:00" and is in Indian Standard Time. */
export function isWithinHours(openHours: string, now = new Date()): boolean {
  const [open, close] = openHours.split("-").map((t) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  });
  const ist = (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440;
  return open <= close ? ist >= open && ist < close : ist >= open || ist < close;
}

/**
 * The order simulator: status is a function of elapsed time, so no worker is needed.
 * `stepSeconds` is how long each stage lasts.
 */
export function orderStatus(placedAt: Date, cancelledAt: Date | null, stepSeconds: number, now = new Date()): OrderStatus {
  if (cancelledAt) return "CANCELLED";
  const flow = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
  const step = Math.floor((now.getTime() - placedAt.getTime()) / (stepSeconds * 1000));
  return flow[Math.min(Math.max(step, 0), flow.length - 1)];
}

export const canCancel = (s: OrderStatus) => s === "PLACED" || s === "ACCEPTED" || s === "PREPARING";
