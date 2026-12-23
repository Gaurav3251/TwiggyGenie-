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
  lat: number;
  lng: number;
}
