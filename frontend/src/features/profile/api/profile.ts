import { api } from "@/lib/api";
import type { City, User } from "@/types";

export type Areas = Record<City, { name: string }[]>;

export const fetchAreas = () => api<Areas>("/areas");
export const saveProfile = (profile: unknown) => api<User>("/me", profile, "PUT");
