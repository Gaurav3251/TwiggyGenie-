"""API, MCP and agent against a real server and database. The LLM is scripted, so no key is needed."""

import os

import httpx
import pytest
from helpers import agent, call, code, first_dish, placed, scripted
from langchain_core.messages import AIMessage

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
