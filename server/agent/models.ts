import type { BaseMessage } from "@langchain/core/messages";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChatGroq } from "@langchain/groq";
import { config } from "../config.js";
import { AppError } from "../errors.js";
import type { ToolSpec } from "./toolbox.js";

export type Model = (messages: BaseMessage[], tools: ToolSpec[]) => Promise<any>;

/** Gemini first; Groq takes over when Gemini fails or runs out of free quota. */
export function defaultModel(): Model {
  const providers = [
    config.geminiKey &&
      new ChatGoogleGenerativeAI({ model: config.geminiModel, apiKey: config.geminiKey, temperature: 0, maxRetries: 1 }),
    config.groqKey && new ChatGroq({ model: config.groqModel, apiKey: config.groqKey, temperature: 0, maxRetries: 1 }),
  ].filter((p) => !!p);

  return async (messages, tools) => {
    if (!providers.length) throw new AppError("no_llm", "No LLM key is configured. Set GEMINI_API_KEY.", 503);
    const specs = tools.map((t) => ({ type: "function" as const, function: { name: t.name, description: t.description, parameters: t.schema } }));
    let failure: unknown;
    for (const provider of providers) {
      try {
        return await provider.bindTools(specs).invoke(messages);
      } catch (err) {
        console.error("model call failed", err instanceof Error ? err.message : err);
        failure = err;
      }
    }
    console.error(failure);
    throw new AppError("llm_unavailable", "The assistant is busy or out of free quota. Please try again shortly.", 503);
  };
}
