import type { Allergen, City, Cuisine, Diet } from "@/types";

export const DIETS: Diet[] = ["veg", "jain", "eggetarian", "nonveg"];
export const ALLERGENS: Allergen[] = ["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"];
export const CITIES: City[] = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
export const CUISINES: Cuisine[] = ["South Indian", "North Indian", "Biryani", "Chinese", "Street Food", "Healthy", "Seafood", "Desserts"];
export const DIET_LABELS: Record<Diet, string> = { veg: "Vegetarian", jain: "Jain", eggetarian: "Eggetarian", nonveg: "Non-vegetarian" };
