import { HumanMessage } from "@langchain/core/messages";
import { Command } from "@langchain/langgraph";
import type { buildGraph, Turn } from "./graph.js";

/** One user message. Resumes the paused graph when a confirmation is waiting. */
export async function runTurn(graph: ReturnType<typeof buildGraph>, threadId: string, message: string, turn: Turn) {
  const config = { configurable: { thread_id: threadId, turn }, recursionLimit: 40 };
  const state = await graph.getState(config);
  const waiting = state.tasks.some((t) => t.interrupts.length);
  await graph.invoke(waiting ? new Command({ resume: message }) : { messages: [new HumanMessage(message)] }, config);
}
