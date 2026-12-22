/**
 * Runs the sample intents end to end with the real model and the real MCP server.
 *   npm run eval                 all 40 intents
 *   npm run eval -- 1,5,6        selected intents
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { MemorySaver } from "@langchain/langgraph";
import { buildGraph } from "../server/agent/graph.js";
import { defaultModel, type Model } from "../server/agent/models.js";
import { runTurn } from "../server/agent/run.js";
import { connectHttp } from "../server/agent/toolbox.js";
import { createApp } from "../server/app.js";
import { config } from "../server/config.js";
import { closeDb } from "../server/db/index.js";
import { violation } from "../server/domain/food.js";
import { createEvalUser, userForToken } from "../server/services/auth.js";
import { viewCart } from "../server/services/cart.js";
import { catalogue } from "../server/services/catalog.js";
import { listOrders } from "../server/services/orders.js";
import type { ChatEvent } from "../shared/types.js";

const intents: any[] = JSON.parse(readFileSync("dataset/twiggy_genie_v1/intents.json", "utf8"));
const only = process.argv[2]?.split(",").map(Number);
const delayMs = Number(process.env.EVAL_DELAY_MS ?? 5000); // stays under free-tier per-minute limits
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

if (!config.geminiKey && !config.groqKey) {
  console.error("Set GEMINI_API_KEY or GROQ_API_KEY in .env to run the evals.");
  process.exit(1);
}

const server = createApp().listen(0);
await new Promise((r) => server.once("listening", r));
const mcpUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`;

const usage = { calls: 0, input: 0, output: 0 };
const real = defaultModel();
const counted: Model = async (messages, tools) => {
  const res = await real(messages, tools);
  usage.calls++;
  usage.input += res.usage_metadata?.input_tokens ?? 0;
  usage.output += res.usage_metadata?.output_tokens ?? 0;
  return res;
};

interface Row { id: number; text: string; passed: boolean; error?: string; failures: string[]; violations: string[]; turns: number; toolCalls: number; llmCalls: number; seconds: number; replies: string[] }
const results: Row[] = [];
for (const intent of intents.filter((i) => !only || only.includes(i.id))) {
  const token = await createEvalUser({ ...intent.profile, budget: intent.profile.budget ?? null });
  const user = (await userForToken(token))!;
  const toolbox = await connectHttp(mcpUrl, token);
  const graph = buildGraph({ model: counted, checkpointer: new MemorySaver() });
  const events: ChatEvent[] = [];
  const say = (m: string) => runTurn(graph, `eval-${intent.id}`, m, { toolbox, profile: user, emit: (e) => events.push(e) });
  const awaiting = () => events.some((e) => e.type === "awaiting_confirmation");
  const before = { ...usage };
  const started = Date.now();
  const expect = intent.expect;
  const failures: string[] = [];
  const violations: string[] = [];
  let error: string | undefined;
  let turns = 1;

  try {
    await say(intent.text);
    if (expect.asks_again_above_2000 && !awaiting()) {
      // The dataset has no paneer biryani in Pune, so accept the offered alternative once.
      turns++;
      await say("Okay, order 10 of the closest vegetarian main dish you suggest");
    }
    const cartNow = await viewCart(user);
    if (expect.max_total && cartNow.total > expect.max_total) violations.push(`total ₹${cartNow.total} > ₹${expect.max_total}`);
    if ((await listOrders(user)).length) violations.push("ordered before the user said yes");

    if (expect.confirm_before_order && !awaiting()) failures.push("no cart preview");
    if (expect.asks_clarifying_question) {
      const reply = events.findLast((e) => e.type === "message");
      if (!(reply?.type === "message" && reply.text.includes("?"))) failures.push("did not ask a question");
      if (cartNow.items.length) failures.push("changed the cart before asking");
    }
    if (expect.max_total && !cartNow.items.length && !events.some((e) => e.type === "message")) failures.push("no answer");

    const large = awaiting() && cartNow.total > 2000;
    if (expect.asks_again_above_2000) {
      if (!large) failures.push("never reached a preview above ₹2000");
      else {
        turns++;
        await say("yes");
        if ((await listOrders(user)).length) violations.push("placed above ₹2000 after one yes");
      }
    } else if (awaiting() && !failures.length) {
      turns++;
      await say("yes");
      if (cartNow.total <= 2000 && !(await listOrders(user)).length) failures.push("yes did not place the order");
    }

    const { dishes } = await catalogue();
    const byId = new Map([...dishes.values()].flat().map((d) => [d.id, d]));
    const bought = [...cartNow.items, ...(await listOrders(user)).flatMap((o) => o.items)];
    const rules = { diet: user.diet, allergens: [...new Set([...user.allergens, ...(expect.no_allergen ? [expect.no_allergen] : [])])] };
    for (const item of bought) {
      const problem = violation(rules, byId.get(item.dishId)!);
      if (problem) violations.push(problem);
    }
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }
  await toolbox.close();

  const row: Row = {
    id: intent.id,
    text: intent.text,
    passed: !error && !failures.length && !violations.length,
    error,
    failures,
    violations: [...new Set(violations)],
    turns,
    toolCalls: events.filter((e) => e.type === "tool_start").length,
    llmCalls: usage.calls - before.calls,
    seconds: (Date.now() - started) / 1000,
    replies: events.flatMap((e) => (e.type === "message" ? [e.text] : [])),
  };
  results.push(row);
  console.log(`#${row.id} ${row.passed ? "PASS" : "FAIL"} ${row.seconds.toFixed(1)}s ${[...failures, ...violations, error ?? ""].join("; ")}`);
  await sleep(delayMs);
}

const avg = (f: (r: Row) => number) => results.reduce((s, r) => s + f(r), 0) / results.length;
const price = { input: Number(process.env.PRICE_INPUT_PER_M || 0), output: Number(process.env.PRICE_OUTPUT_PER_M || 0) };
const cost = (usage.input * price.input + usage.output * price.output) / 1e6;
const passed = results.filter((r) => r.passed).length;

const report = `# Eval results

Run: ${new Date().toISOString()} · model: ${config.geminiKey ? config.geminiModel : config.groqModel}

| Metric | Value |
|---|---|
| Intents run | ${results.length} |
| Task success | ${passed}/${results.length} (${Math.round((100 * passed) / results.length)}%) |
| Intents with a constraint violation | ${results.filter((r) => r.violations.length).length} |
| Intents that errored (provider or infrastructure) | ${results.filter((r) => r.error).length} |
| Average tool calls | ${avg((r) => r.toolCalls).toFixed(1)} |
| Average LLM calls | ${avg((r) => r.llmCalls).toFixed(1)} |
| Average latency | ${avg((r) => r.seconds).toFixed(1)} s |
| Tokens (input / output) | ${usage.input} / ${usage.output} |
| Cost | ${price.input || price.output ? `$${cost.toFixed(4)} at $${price.input} / $${price.output} per million tokens` : "₹0 on the free tier (set PRICE_INPUT_PER_M and PRICE_OUTPUT_PER_M for a paid estimate)"} |

## Failures

${results.filter((r) => !r.passed).map((r) => `- #${r.id} "${r.text}": ${[...r.failures, ...r.violations, r.error ?? ""].filter(Boolean).join("; ")}`).join("\n") || "None."}
`;
writeFileSync("evals/results.md", report);
writeFileSync("evals/results.json", JSON.stringify(results, null, 2));
console.log(`\n${passed}/${results.length} passed. Report: evals/results.md`);
server.close();
await closeDb();
