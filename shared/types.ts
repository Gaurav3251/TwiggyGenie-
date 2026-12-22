export const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
export type Diet = (typeof DIETS)[number];

export const ALLERGENS = ["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"] as const;
export type Allergen = (typeof ALLERGENS)[number];

export const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"] as const;
export type City = (typeof CITIES)[number];

export const ORDER_STATUSES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Orders above this total need an extra, explicit confirmation. */
export const LARGE_ORDER_LIMIT = 2000;

export interface Profile {
  diet: Diet;
  allergens: Allergen[];
  city: City;
  budget: number | null;
  address: string;
  lat: number;
  lng: number;
}

export interface CartLine {
  dishId: string;
  name: string;
  quantity: number;
  price: number;
  lineTotal: number;
}

export interface CartView {
  restaurantId: string | null;
  restaurantName: string | null;
  items: CartLine[];
  total: number;
  etaMinutes: number | null;
  warnings: string[];
}

export interface OrderView {
  orderId: string;
  restaurantName: string;
  status: OrderStatus;
  items: CartLine[];
  total: number;
  address: string;
  placedAt: string;
  etaMinutes: number;
}

/** One event of the streaming chat endpoint. */
export type ChatEvent =
  | { type: "tool_start"; id: string; name: string; args: unknown }
  | { type: "tool_end"; id: string; name: string; ok: boolean; result: unknown }
  | { type: "message"; text: string }
  | { type: "awaiting_confirmation"; total: number; large: boolean }
  | { type: "order_placed"; orderId: string }
  | { type: "error"; message: string }
  | { type: "done" };
