import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import type { ChatEvent, Profile } from "../../shared/types.js";
import { config } from "../config.js";
import { database } from "../db/index.js";
import { buildGraph } from "./graph.js";
import { defaultModel } from "./models.js";
import { runTurn } from "./run.js";
import { connectHttp } from "./toolbox.js";

let graph: ReturnType<typeof buildGraph> | undefined;

export async function chat(input: { token: string; userId: number; profile: Profile; threadId: string; message: string; emit: (e: ChatEvent) => void }) {
  graph ??= buildGraph({ model: defaultModel(), checkpointer: new PostgresSaver(database().pool) });
  const toolbox = await connectHttp(config.mcpUrl, input.token);
  try {
    // The user id is part of the thread id, so nobody can resume another user's conversation.
    await runTurn(graph, `${input.userId}:${input.threadId}`, input.message, { toolbox, profile: input.profile, emit: input.emit });
  } finally {
    await toolbox.close();
  }
}
