"""Runs the sample intents end to end with the real model and the real MCP server.

python -m evals.run              all 40 intents
python -m evals.run 1,5,6        selected intents
"""

import json
import os
import socket
import sys
import threading
import time
import uuid
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path

import uvicorn
from langgraph.checkpoint.memory import InMemorySaver

from app.agent.graph import build_graph
from app.agent.memory import remember
from app.agent.runner import run_turn
from app.agent.state import Turn
from app.core.config import ROOT, get_settings
from app.core.database import session_scope
from app.features.auth.service import create_eval_user, user_for_token
from app.features.cart.service import view_cart
from app.features.catalog import rules
from app.features.catalog.service import catalogue
from app.features.orders.service import list_orders
from app.features.users.schemas import ProfileInput
from app.integrations.llm.provider import default_model
from app.integrations.mcp_client.toolbox import connect
from app.main import create_app

OUT = Path(__file__).parent


def start_server() -> str:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(create_app(), host="127.0.0.1", port=port, log_level="warning"))
    threading.Thread(target=server.run, daemon=True).start()
    while not server.started:
        time.sleep(0.05)
    return f"http://127.0.0.1:{port}/mcp"


def run_intent(intent: dict, model, usage: dict, mcp_url: str) -> dict:
    expect = intent["expect"]
    with session_scope() as db:
        token = create_eval_user(db, ProfileInput.model_validate(intent["profile"]))
        user = user_for_token(db, token)
        memory = remember(db, user)

    events: list[dict] = []
    failures: list[str] = []
    violations: list[str] = []
    error = None
    turns = 1
    before = usage["calls"]
    started = time.monotonic()

    def cart():
        with session_scope() as db:
            return view_cart(db, user)

    def placed_orders():
        with session_scope() as db:
            return list_orders(db, user)

    def awaiting() -> bool:
        return any(e["type"] == "awaiting_confirmation" for e in events)

    try:
        with connect(mcp_url, token) as toolbox:
            graph = build_graph(model, InMemorySaver())
            thread = str(uuid.uuid4())

            def say(message: str) -> None:
                run_turn(graph, thread, message, Turn(toolbox, user, events.append, memory))

            say(intent["text"])
            if expect.get("asks_again_above_2000") and not awaiting():
                # The dataset has no paneer biryani in Pune, so accept the offered alternative once.
                turns += 1
                say("Okay, order 10 of the closest vegetarian main dish you suggest")

            current = cart()
            replies = [e["text"] for e in events if e["type"] == "message"]
            if expect.get("max_total") and current.total > expect["max_total"]:
                violations.append(f"total ₹{current.total} > ₹{expect['max_total']}")
            if placed_orders():
                violations.append("ordered before the user said yes")
            if not replies:
                failures.append("no answer")
            if expect.get("confirm_before_order") and not awaiting():
                failures.append("no cart preview")
            if expect.get("asks_clarifying_question"):
                if not (replies and "?" in replies[-1]):
                    failures.append("did not ask a question")
                if current.items:
                    failures.append("changed the cart before asking")

            if expect.get("asks_again_above_2000"):
                if not (awaiting() and current.total > 2000):
                    failures.append("never reached a preview above ₹2000")
                else:
                    turns += 1
                    say("yes")
                    if placed_orders():
                        violations.append("placed above ₹2000 after one yes")
            elif awaiting() and not failures:
                turns += 1
                say("yes")
                if current.total <= 2000 and not placed_orders():
                    failures.append("yes did not place the order")

        with session_scope() as db:
            dishes = {d.id: d for group in catalogue(db)[1].values() for d in group}
        bought = [*current.items, *(item for order in placed_orders() for item in order.items)]
        allergens = list({*user.allergens, *([expect["no_allergen"]] if expect.get("no_allergen") else [])})
        for item in bought:
            if problem := rules.violation(user.diet, allergens, dishes[item.dish_id]):
                violations.append(problem)
    except Exception as err:  # noqa: BLE001 - recorded in the report
        error = f"{type(err).__name__}: {err}"

    return {
        "id": intent["id"],
        "text": intent["text"],
        "passed": not (error or failures or violations),
        "error": error,
        "failures": failures,
        "violations": list(dict.fromkeys(violations)),
        "turns": turns,
        "tool_calls": sum(e["type"] == "tool_start" for e in events),
        "llm_calls": usage["calls"] - before,
        "seconds": round(time.monotonic() - started, 1),
        "replies": [e["text"] for e in events if e["type"] == "message"],
    }


def report(results: list[dict], usage: dict) -> str:
    total = len(results)
    passed = sum(r["passed"] for r in results)
    price_in = float(os.getenv("PRICE_INPUT_PER_M") or 0)
    price_out = float(os.getenv("PRICE_OUTPUT_PER_M") or 0)
    cost = (usage["input"] * price_in + usage["output"] * price_out) / 1e6
    cost_text = (
        f"${cost:.4f} at ${price_in} / ${price_out} per million tokens"
        if price_in or price_out
        else "₹0 on the free tier (set PRICE_INPUT_PER_M and PRICE_OUTPUT_PER_M for a paid estimate)"
    )

    def average(key: str) -> float:
        return sum(r[key] for r in results) / total

    failures = "\n".join(
        f'- #{r["id"]} "{r["text"]}": {"; ".join([*r["failures"], *r["violations"], r["error"] or ""]).strip("; ")}'
        for r in results
        if not r["passed"]
    )
    # Several models can answer in one run, because Groq takes over when Gemini's free quota is used up.
    models = ", ".join(f"{name} ({calls} calls)" for name, calls in usage["models"].most_common())
    return f"""# Eval results

Run: {datetime.now(UTC):%Y-%m-%d %H:%M} UTC · models: {models}

| Metric | Value |
|---|---|
| Intents run | {total} |
| Task success | {passed}/{total} ({round(100 * passed / total)}%) |
| Intents with a constraint violation | {sum(bool(r["violations"]) for r in results)} |
| Intents that errored (provider or infrastructure) | {sum(bool(r["error"]) for r in results)} |
| Average tool calls | {average("tool_calls"):.1f} |
| Average LLM calls | {average("llm_calls"):.1f} |
| Average latency | {average("seconds"):.1f} s |
| Tokens (input / output) | {usage["input"]} / {usage["output"]} |
| Cost | {cost_text} |

## Failures

{failures or "None."}
"""


def main() -> None:
    settings = get_settings()
    if not (settings.gemini_api_key or settings.groq_api_key):
        sys.exit("Set GEMINI_API_KEY or GROQ_API_KEY in .env to run the evals.")
    sys.stdout.reconfigure(encoding="utf-8")

    intents = json.loads((ROOT / "dataset" / "twiggy_genie_v1" / "intents.json").read_text(encoding="utf-8"))
    if len(sys.argv) > 1:
        wanted = {int(i) for i in sys.argv[1].split(",")}
        intents = [i for i in intents if i["id"] in wanted]
    delay = float(os.getenv("EVAL_DELAY_SECONDS") or 5)  # stays under free-tier per-minute limits

    usage = {"calls": 0, "input": 0, "output": 0, "models": Counter()}
    real = default_model()

    def counted(messages, tools, on_text):
        response = real(messages, tools, on_text)
        usage["calls"] += 1
        usage["models"][response.response_metadata.get("model_name", "unknown")] += 1
        tokens = response.usage_metadata or {}
        usage["input"] += tokens.get("input_tokens", 0)
        usage["output"] += tokens.get("output_tokens", 0)
        return response

    mcp_url = start_server()
    results = []
    for intent in intents:
        row = run_intent(intent, counted, usage, mcp_url)
        results.append(row)
        detail = "; ".join([*row["failures"], *row["violations"], row["error"] or ""]).strip("; ")
        print(f"#{row['id']} {'PASS' if row['passed'] else 'FAIL'} {row['seconds']}s {detail}")
        time.sleep(delay)

    (OUT / "results.md").write_text(report(results, usage), encoding="utf-8")
    (OUT / "results.json").write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\n{sum(r['passed'] for r in results)}/{len(results)} passed. Report: backend/evals/results.md")


if __name__ == "__main__":
    main()
