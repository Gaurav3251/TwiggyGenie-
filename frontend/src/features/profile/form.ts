import { useState } from "react";
import type { Allergen, City, Diet, User } from "@/types";

export interface ProfileForm {
  diet: Diet;
  allergens: Allergen[];
  city: City;
  area: string;
  /** Flat and street. The area sets the location used for delivery times. */
  street: string;
  budget: string;
}

export const fromUser = (user: User): ProfileForm => ({
  diet: user.diet,
  allergens: user.allergens,
  city: user.city,
  area: user.area,
  street: user.address.replace(`${user.area}, ${user.city}`, "").replace(/,\s*$/, ""),
  budget: user.budget?.toString() ?? "",
});

/** Without an area the city's default is used. */
export const toPayload = ({ street, budget, ...rest }: ProfileForm) => ({
  ...rest,
  budget: budget ? Number(budget) : null,
  address: street.trim() ? [street.trim(), rest.area, rest.city].filter(Boolean).join(", ") : null,
});

export const useProfileForm = (initial?: ProfileForm) =>
  useState<ProfileForm>(initial ?? { diet: "veg", allergens: [], city: "Bengaluru", area: "MG Road", street: "", budget: "500" });
