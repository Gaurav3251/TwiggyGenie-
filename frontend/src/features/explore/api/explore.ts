import { api } from "@/lib/api";
import type { Dish } from "@/types";

export interface Place {
  restaurant_id: string;
  name: string;
  cuisine: string;
  rating: number;
  eta_minutes: number;
  dishes: Dish[];
}

export interface Menu {
  restaurant_id: string;
  name: string;
  cuisine: string;
  rating: number;
  open: boolean;
  delivers_to_you: boolean;
  dishes: Dish[];
  hidden_unsafe_dishes: number;
}

export interface Filters {
  query: string;
  cuisine: string;
  maxPrice: string;
  maxEta: string;
  vegOnly: boolean;
  spicy: boolean;
}

export const NO_FILTERS: Filters = { query: "", cuisine: "", maxPrice: "", maxEta: "", vegOnly: false, spicy: false };

export function toQuery(f: Filters): string {
  const params = new URLSearchParams({ limit: "30" });
  if (f.query.trim()) params.set("query", f.query.trim());
  if (f.cuisine) params.set("cuisine", f.cuisine);
  if (f.maxPrice) params.set("max_price", f.maxPrice);
  if (f.maxEta) params.set("max_eta_minutes", f.maxEta);
  if (f.vegOnly) params.set("veg_only", "true");
  if (f.spicy) params.set("min_spice", "3");
  return params.toString();
}

export const searchPlaces = (f: Filters) =>
  api<{ results: Place[]; total_restaurants: number; note: string | null }>(`/restaurants?${toQuery(f)}`);
export const fetchMenu = (id: string) => api<Menu>(`/restaurants/${encodeURIComponent(id)}/menu`);
