import { api } from "@/lib/api";
import type { User } from "@/types";

type Session = { token: string; user: User };

export const login = (email: string, password: string) => api<Session>("/auth/login", { email, password });
export const signup = (email: string, password: string, profile: unknown) =>
  api<Session>("/auth/signup", { email, password, profile });
export const fetchMe = () => api<User>("/me");
