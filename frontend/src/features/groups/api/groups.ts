import { api } from "@/lib/api";
import type { Dish } from "@/types";

export interface Group {
  code: string;
  restaurantId: string;
  restaurantName: string;
  open: boolean;
  expiresAt: string;
  items: { id: number; guest: string; name: string; quantity: number; lineTotal: number }[];
  total: number;
}

export type GuestGroup = Group & { dishes: Dish[] };

export const startGroup = (restaurantId: string) => api<Group>("/groups", { restaurantId });
export const fetchMyGroup = () => api<Group | null>("/groups/mine");
export const closeGroup = (code: string) => api(`/groups/${code}/close`, undefined, "POST");
export const collectGroup = (code: string, replaceCart: boolean) =>
  api<{ skipped: string[] }>(`/groups/${code}/collect`, { replaceCart });

export const fetchGuestGroup = (code: string) => api<GuestGroup>(`/groups/${encodeURIComponent(code)}`);
export const addGuestItem = (code: string, guest: string, dishId: string) =>
  api<{ id: number; key: string }>(`/groups/${encodeURIComponent(code)}/items`, { guest, dishId, quantity: 1 });
export const removeGuestItem = (code: string, id: number, key: string) =>
  api(`/groups/${encodeURIComponent(code)}/items/${id}`, undefined, "DELETE", { "X-Item-Key": key });
