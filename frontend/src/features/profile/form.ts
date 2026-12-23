import { useState } from "react";
import type { Allergen, City, Diet, User } from "@/types";

export interface ProfileForm {
  diet: Diet;
  allergens: Allergen[];
  city: City;
  area: string;
  budget: string;
}

export const fromUser = (user: User): ProfileForm => ({
  diet: user.diet,
  allergens: user.allergens,
  city: user.city,
  area: user.address.split(",")[0],
  budget: user.budget?.toString() ?? "",
});

/** An empty or unknown area means the city's default. */
export const toPayload = (f: ProfileForm) => ({ ...f, budget: f.budget ? Number(f.budget) : null });

export const useProfileForm = (initial?: ProfileForm) =>
  useState<ProfileForm>(initial ?? { diet: "veg", allergens: [], city: "Bengaluru", area: "", budget: "500" });
