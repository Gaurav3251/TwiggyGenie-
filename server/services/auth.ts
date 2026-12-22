import { createHash, randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { AREAS } from "../../shared/areas.js";
import { ALLERGENS, CITIES, DIETS, type Profile } from "../../shared/types.js";
import { db } from "../db/index.js";
import { apiTokens, users } from "../db/schema.js";
import { AppError } from "../errors.js";

const TOKEN_DAYS = 30;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export const profileSchema = z.object({
  diet: z.enum(DIETS),
  allergens: z.array(z.enum(ALLERGENS)).default([]),
  city: z.enum(CITIES),
  budget: z.number().int().positive().max(100000).nullish(),
  area: z.string().optional(),
  address: z.string().max(200).optional(),
});
export type ProfileInput = z.infer<typeof profileSchema>;

export const credentialsSchema = z.object({ email: z.email().max(200), password: z.string().min(8).max(72) });

function profileColumns(p: ProfileInput) {
  const area = AREAS[p.city].find((a) => a.name === p.area) ?? AREAS[p.city][0];
  return {
    diet: p.diet,
    allergens: p.allergens,
    city: p.city,
    budget: p.budget ?? null,
    address: p.address?.trim() || `${area.name}, ${p.city}`,
    lat: area.lat,
    lng: area.lng,
  };
}

export type User = Profile & { id: number; email: string };

export function toUser(row: typeof users.$inferSelect): User {
  const { id, email, diet, allergens, city, budget, address, lat, lng } = row;
  return { id, email, diet, allergens, city, budget, address, lat, lng };
}

export async function issueToken(userId: number): Promise<string> {
  const token = `twg_${randomBytes(32).toString("base64url")}`;
  const expiresAt = new Date(Date.now() + TOKEN_DAYS * 86_400_000);
  await db().insert(apiTokens).values({ tokenHash: sha(token), userId, expiresAt });
  return token;
}

export async function createUser(email: string, password: string, profile: ProfileInput): Promise<User> {
  const passwordHash = await bcrypt.hash(password, 10);
  const [row] = await db()
    .insert(users)
    .values({ email: email.toLowerCase(), passwordHash, ...profileColumns(profile) })
    .onConflictDoNothing()
    .returning();
  if (!row) throw new AppError("email_taken", "That email is already registered", 409);
  return toUser(row);
}

export async function login(email: string, password: string): Promise<{ token: string; user: User }> {
  const [row] = await db().select().from(users).where(eq(users.email, email.toLowerCase()));
  if (!row || !(await bcrypt.compare(password, row.passwordHash)))
    throw new AppError("bad_credentials", "Wrong email or password", 401);
  return { token: await issueToken(row.id), user: toUser(row) };
}

export async function userForToken(token: string): Promise<User | null> {
  const [row] = await db()
    .select({ user: users })
    .from(apiTokens)
    .innerJoin(users, eq(users.id, apiTokens.userId))
    .where(and(eq(apiTokens.tokenHash, sha(token)), gt(apiTokens.expiresAt, new Date())));
  return row ? toUser(row.user) : null;
}

export async function updateProfile(userId: number, profile: ProfileInput): Promise<User> {
  const [row] = await db().update(users).set(profileColumns(profile)).where(eq(users.id, userId)).returning();
  return toUser(row);
}

/** For POST /api/eval/token: a brand new user with the given profile. */
export async function createEvalUser(profile: ProfileInput): Promise<string> {
  const user = await createUser(`eval-${randomUUID()}@eval.invalid`, randomUUID(), profile);
  return issueToken(user.id);
}
