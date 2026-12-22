import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return value;
}

const num = (name: string, fallback: number) => Number(process.env[name] || fallback);

export const config = {
  get databaseUrl() {
    return required("DATABASE_URL");
  },
  get geminiKey() {
    return process.env.GEMINI_API_KEY || "";
  },
  get groqKey() {
    return process.env.GROQ_API_KEY || "";
  },
  geminiModel: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  groqModel: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
  enforceOpenHours: process.env.ENFORCE_OPEN_HOURS === "true",
  orderStepSeconds: num("ORDER_STEP_SECONDS", 60),
  confirmationTtlSeconds: num("CONFIRMATION_TTL_SECONDS", 600),
  dailyMessageLimit: num("DAILY_MESSAGE_LIMIT", 40),
  port: num("PORT", 3000),
  /** Where Genie reaches the MCP server. Vercel sets the production host name itself. */
  get mcpUrl() {
    const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    return process.env.MCP_URL || (host ? `https://${host}/mcp` : `http://127.0.0.1:${this.port}/mcp`);
  },
};
