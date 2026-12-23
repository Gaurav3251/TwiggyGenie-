"""API, MCP and agent against a real server and database. The LLM is scripted, so no key is needed."""

import json
import os
import socket
import threading
import time
import uuid

import httpx
import pytest
import uvicorn
from langchain_core.messages import AIMessage
from langgraph.checkpoint.memory import InMemorySaver

from app.agent.graph import build_graph
from app.agent.runner import run_turn
from app.agent.state import Turn
from app.features.users.schemas import UserView
from app.integrations.mcp_client.toolbox import connect
from app.main import create_app

pytestmark = pytest.mark.skipif(not os.getenv("TEST_DATABASE_URL"), reason="TEST_DATABASE_URL is not set")

TOOLS = [
    "add_to_cart",
    "cancel_order",
    "get_menu",
    "place_order",
    "preview_order",
    "search_restaurants",
    "track_order",
    "view_cart",
]


@pytest.fixture(scope="module")
def base():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(create_app(), host="127.0.0.1", port=port, log_level="warning"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    while not server.started:
        time.sleep(0.05)
    yield f"http://127.0.0.1:{port}"
    server.should_exit = True
    thread.join(timeout=10)


@pytest.fixture
def new_user(base):
    opened = []

    def make(diet="veg", allergens=(), city="Bengaluru"):
        profile = {"diet": diet, "allergens": list(allergens), "city": city}
        token = httpx.post(f"{base}/api/eval/token", json=profile).raise_for_status().json()["token"]
        me = httpx.get(f"{base}/api/me", headers={"Authorization": f"Bearer {token}"}).raise_for_status().json()
        context = connect(f"{base}/mcp", token)
        opened.append(context)
        return context.__enter__(), UserView.model_validate(me), token

    yield make
    for context in opened:
        context.__exit__(None, None, None)


def first_dish(box, **filters):
    return box.call("search_restaurants", filters).data["results"][0]["dishes"][0]


def code(result):
    return result.data["error"]["code"]


def test_mcp_needs_a_token(base):
    assert httpx.post(f"{base}/mcp", json={}).status_code == 401


def test_exactly_the_required_tools(new_user):
    box, _, _ = new_user()
    assert sorted(t["name"] for t in box.specs) == TOOLS


def test_rest_filters(base, new_user):
    _, _, token = new_user()
    params = {"max_price": 300, "min_rating": 4, "veg_only": "true", "max_eta_minutes": 60}
    res = httpx.get(f"{base}/api/restaurants", params=params, headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    results = res.json()["results"]
    assert results
    assert all(r["rating"] >= 4 and r["eta_minutes"] <= 60 for r in results)
    assert all(d["price"] <= 300 for r in results for d in r["dishes"])


def test_ordering_needs_a_valid_confirmation(new_user):
    box, _, _ = new_user(allergens=["peanut"])
    dish = first_dish(box)
    box.call("add_to_cart", {"dish_id": dish["dish_id"]})
    assert code(box.call("place_order", {"confirmation_id": "made-up"})) == "invalid_confirmation"

    stale = box.call("preview_order", {}).data["confirmation_id"]
    box.call("add_to_cart", {"dish_id": dish["dish_id"]})
    assert code(box.call("place_order", {"confirmation_id": stale})) == "cart_changed"

    confirmation = box.call("preview_order", {}).data["confirmation_id"]
    other, _, _ = new_user()
    assert not other.call("place_order", {"confirmation_id": confirmation}).ok

    placed = box.call("place_order", {"confirmation_id": confirmation})
    assert placed.data["status"] == "PLACED"
    assert code(box.call("place_order", {"confirmation_id": confirmation})) == "invalid_confirmation"
    order_id = placed.data["orderId"]
    assert code(other.call("track_order", {"order_id": order_id})) == "no_order"
    assert box.call("cancel_order", {"order_id": order_id}).data["status"] == "CANCELLED"


def test_allergen_and_off_diet_dishes_are_never_added(new_user):
    meat, _, _ = new_user("nonveg", city="Chennai")
    chicken, prawn = first_dish(meat, query="chicken"), first_dish(meat, query="prawn")
    veg, _, _ = new_user("veg", ["shellfish"], "Chennai")
    assert code(veg.call("add_to_cart", {"dish_id": chicken["dish_id"]})) == "unsafe_dish"
    assert code(veg.call("add_to_cart", {"dish_id": prawn["dish_id"]})) == "unsafe_dish"
    assert veg.call("search_restaurants", {"query": "prawn"}).data["results"] == []


def test_large_orders_need_a_flag(new_user):
    box, _, _ = new_user(city="Mumbai")
    box.call("add_to_cart", {"dish_id": first_dish(box)["dish_id"], "quantity": 30})
    preview = box.call("preview_order", {}).data
    assert preview["requires_large_order_confirmation"]
    confirmation = {"confirmation_id": preview["confirmation_id"]}
    assert code(box.call("place_order", confirmation)) == "large_order"
    assert box.call("place_order", {**confirmation, "confirm_large_order": True}).ok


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
    graph = build_graph(model, InMemorySaver())
    events: list[dict] = []
    thread = str(uuid.uuid4())
    return events, lambda message: run_turn(graph, thread, message, Turn(box, user, events.append))


def placed(events):
    return sum(e["type"] == "order_placed" for e in events)


def test_agent_waits_for_yes_and_asks_twice_above_2000(new_user):
    box, user, _ = new_user(city="Delhi")
    events, say = agent(box, user, scripted)
    say("order food")
    assert any(e["type"] == "awaiting_confirmation" for e in events)
    say("yes")
    assert placed(events) == 0
    say("yes")
    assert placed(events) == 1
    say("track my order")
    assert events[-1]["type"] == "message"


def test_agent_does_not_order_without_yes(new_user):
    box, user, _ = new_user(city="Delhi")
    events, say = agent(box, user, scripted)
    for message in ("order food", "no", "yes"):
        say(message)
    assert placed(events) == 0


def test_agent_keeps_stated_restrictions(new_user):
    box, user, _ = new_user("nonveg", city="Delhi")

    def searcher(messages, tools):
        return call("search_restaurants", {}) if messages[-1].type == "human" else AIMessage("here")

    events, say = agent(box, user, searcher)
    say("I am vegetarian, no peanuts")
    say("show me dinner")
    args = [e["args"] for e in events if e["type"] == "tool_start"][-1]
    assert args["diet"] == "veg" and args["exclude_allergens"] == ["peanut"]
