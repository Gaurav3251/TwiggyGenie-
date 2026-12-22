import type { Allergen, Diet } from "../../shared/types.js";

export interface FoodTags {
  name: string;
  vegType: "veg" | "egg" | "nonveg";
  jainFriendly: boolean;
  allergens: string[];
}

export function dietAllows(diet: Diet, dish: FoodTags): boolean {
  switch (diet) {
    case "jain":
      return dish.vegType === "veg" && dish.jainFriendly;
    case "veg":
      return dish.vegType === "veg";
    case "eggetarian":
      return dish.vegType !== "nonveg";
    case "nonveg":
      return true;
  }
}

/** Why this dish must not be served to this person, or null when it is safe. */
export function violation(rules: { diet: Diet; allergens: readonly Allergen[] }, dish: FoodTags): string | null {
  const hit = rules.allergens.filter((a) => dish.allergens.includes(a));
  if (hit.length) return `${dish.name} contains ${hit.join(", ")}, which you are allergic to`;
  if (!dietAllows(rules.diet, dish)) return `${dish.name} does not fit a ${rules.diet} diet`;
  return null;
}
