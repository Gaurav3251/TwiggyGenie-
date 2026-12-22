/** Reads allergies and diet the user states in chat, so code can enforce them too. */
import type { Allergen, Diet } from "../../shared/types.js";

const ALIASES: [RegExp, Allergen[]][] = [
  [/peanut|groundnut|mungfali/, ["peanut"]],
  [/tree[\s_-]?nut|cashew|almond|walnut|kaju|badam/, ["tree_nut"]],
  [/\bnuts?\b/, ["peanut", "tree_nut"]],
  [/dairy|milk|lactose|doodh/, ["dairy"]],
  [/gluten|wheat/, ["gluten"]],
  [/\bsoy|soya/, ["soy"]],
  [/\begg/, ["egg"]],
  [/shellfish|prawn|shrimp|crab|seafood/, ["shellfish"]],
];

export function statedAllergens(text: string): Allergen[] {
  const found = new Set<Allergen>();
  // Only the words right after an avoidance phrase, or right before "free" / "allergy".
  const phrases = text
    .toLowerCase()
    .matchAll(/\b(?:allerg(?:ic|y) to|no|without|avoid)\s+([a-z_ -]{2,40})|([a-z_]+)[\s-](?:free|allergy)/g);
  for (const m of phrases) {
    const part = (m[1] ?? m[2]).split(/\b(?:under|below|and i|but|that|which)\b/)[0];
    for (const [pattern, allergens] of ALIASES) if (pattern.test(part)) allergens.forEach((a) => found.add(a));
  }
  return [...found];
}

export function statedDiet(text: string): Diet | undefined {
  const t = text.toLowerCase();
  if (/\bjain\b/.test(t)) return "jain";
  if (/eggetarian/.test(t)) return "eggetarian";
  if (/\b(i am|i'm|im)\s+(a\s+)?(pure\s+)?veg(etarian)?\b|\bvegetarian\b|\bpure veg\b/.test(t)) return "veg";
  return undefined;
}
