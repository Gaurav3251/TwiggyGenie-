/** Shapes returned by the API. The backend's schemas are the source of truth. */
export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export type Allergen = "dairy" | "egg" | "gluten" | "peanut" | "shellfish" | "soy" | "tree_nut";
export type City = "Bengaluru" | "Mumbai" | "Delhi" | "Hyderabad" | "Chennai" | "Pune";

export interface User {
  id: number;
  email: string;
  diet: Diet;
  allergens: Allergen[];
  city: City;
  budget: number | null;
  address: string;
  area: string;
  lat: number;
  lng: number;
}

export type Cuisine = "South Indian" | "North Indian" | "Biryani" | "Chinese" | "Street Food" | "Healthy" | "Seafood" | "Desserts";

/** Search, menu and group results. Their keys are snake_case because MCP tools share the shape. */
export interface Dish {
  dish_id: string;
  name: string;
  price: number;
  veg_type: "veg" | "egg" | "nonveg";
  spice_level: number;
  allergens: string[];
}
