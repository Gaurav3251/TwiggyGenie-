import { api } from "@/lib/api";
import type { User } from "@/types";

type Session = { token: string; user: User };

export const login = (email: string, password: string) => api<Session>("/auth/login", { email, password });
export const signup = (email: string, password: string, profile: unknown) =>
  api<Session>("/auth/signup", { email, password, profile });
/** Revokes the token on the server, or with everywhere every token of this account. */
export const revoke = (everywhere = false) => api("/auth/logout", { everywhere });
export const fetchMe = () => api<User>("/me");
export const forgotPassword = (email: string) => api<{ message: string }>("/auth/forgot", { email });
export const resetPassword = (token: string, password: string) => api("/auth/reset", { token, password });
