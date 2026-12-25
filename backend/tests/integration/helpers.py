"""Shared by the integration tests: small request helpers and a scripted stand-in for the LLM."""

import json
import uuid

from langchain_core.messages import AIMessage
from langgraph.checkpoint.memory import InMemorySaver

from app.agent.graph import build_graph
from app.agent.runner import run_turn
from app.agent.state import Turn


def first_dish(box, **filters):
    return box.call("search_restaurants", filters).data["results"][0]["dishes"][0]


def code(result):
    return result.data["error"]["code"]


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def call(name, args):
    return AIMessage(content="", tool_calls=[{"id": str(uuid.uuid4()), "name": name, "args": args}])


def scripted(messages, tools):
    """Searches, adds 30 of the first dish and previews. place_order must not be offered."""
    assert "place_order" not in [t["name"] for t in tools]
    last = messages[-1]
    if last.type == "human":
        return call("search_restaurants", {})
    data = json.loads(last.content)
    if "results" in data:
        return call("add_to_cart", {"dish_id": data["results"][0]["dishes"][0]["dish_id"], "quantity": 30})
    if "items" in data:
        return call("preview_order", {})
    return AIMessage("done")


def agent(box, user, model):
    graph = build_graph(lambda messages, tools, on_text: model(messages, tools), InMemorySaver())
    events: list[dict] = []
    thread = str(uuid.uuid4())
    return events, lambda message: run_turn(graph, thread, message, Turn(box, user, events.append))


def placed(events):
    return sum(e["type"] == "order_placed" for e in events)
