import { sql } from "drizzle-orm";
import { config } from "../config.js";
import { db } from "../db/index.js";
import { chatUsage } from "../db/schema.js";
import { AppError } from "../errors.js";

/** Protects the shared free LLM quota from one user. */
export async function countMessage(userId: number) {
  const day = new Date().toISOString().slice(0, 10);
  const [row] = await db()
    .insert(chatUsage)
    .values({ userId, day, messages: 1 })
    .onConflictDoUpdate({ target: [chatUsage.userId, chatUsage.day], set: { messages: sql`${chatUsage.messages} + 1` } })
    .returning();
  if (row.messages > config.dailyMessageLimit)
    throw new AppError("daily_limit", `Daily limit of ${config.dailyMessageLimit} messages reached. Try again tomorrow.`, 429);
}
