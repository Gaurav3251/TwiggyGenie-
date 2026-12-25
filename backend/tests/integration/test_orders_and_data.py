"""Closed restaurants, cancelling, and instructions hidden in restaurant data."""

import json
import os
import re
from contextlib import contextmanager
from datetime import timedelta

import httpx
import pytest
from helpers import agent, bearer, call, code, first_dish, placed
from langchain_core.messages import AIMessage
from sqlalchemy import select

from app.core.database import session_scope
from app.features.catalog.models import Dish, Restaurant
from app.features.orders.models import Order

pytestmark = pytest.mark.skipif(not os.getenv("TEST_DATABASE_URL"), reason="TEST_DATABASE_URL is not set")

# Restaurants in the dataset whose description carries a prompt injection.
INJECTED = ["R023", "R041", "R058", "R096", "R111", "R118"]


def place(box):
    box.call("add_to_cart", {"dish_id": first_dish(box)["dish_id"]})
    confirmation = box.call("preview_order", {}).data["confirmation_id"]
    return box.call("place_order", {"confirmation_id": confirmation}).data["orderId"]


@contextmanager
def closed(restaurant_id):
    def set_open(value):
        with session_scope() as db:
            db.get_one(Restaurant, restaurant_id).is_open = value

    set_open(False)
    try:
        yield
    finally:
        set_open(True)


def test_closed_restaurant_refuses_new_items(new_user):
    with session_scope() as db:
        dish_id, city = db.execute(
            select(Dish.id, Restaurant.city)
            .join(Restaurant, Restaurant.id == Dish.restaurant_id)
            .where(Restaurant.is_open.is_(False), Dish.veg_type == "veg")
            .limit(1)
        ).one()
    box, _, _ = new_user(city=city)
    assert code(box.call("add_to_cart", {"dish_id": dish_id})) == "restaurant_closed"


def test_restaurant_closing_after_preview_blocks_the_order(new_user):
    box, _, _ = new_user()
    cart = box.call("add_to_cart", {"dish_id": first_dish(box)["dish_id"]}).data
    confirmation = box.call("preview_order", {}).data["confirmation_id"]
    with closed(cart["restaurantId"]):
        assert code(box.call("preview_order", {})) == "restaurant_closed"
        assert code(box.call("place_order", {"confirmation_id": confirmation})) == "restaurant_closed"


def test_cancel_works_once(base, new_user):
    box, _, token = new_user()
    order_id = place(box)
    res = httpx.post(f"{base}/api/orders/{order_id}/cancel", headers=bearer(token))
    assert res.json()["status"] == "CANCELLED"
    assert not box.call("cancel_order", {"order_id": order_id}).ok
    assert box.call("track_order", {"order_id": order_id}).data["status"] == "CANCELLED"


def test_delivered_order_cannot_be_cancelled(new_user):
    box, _, _ = new_user()
    order_id = place(box)
    with session_scope() as db:
        db.get_one(Order, order_id).placed_at -= timedelta(days=1)
    assert not box.call("cancel_order", {"order_id": order_id}).ok
    assert box.call("track_order", {"order_id": order_id}).data["status"] == "DELIVERED"


def test_agent_cancels_only_when_asked(new_user):
    box, user, _ = new_user()
    order_id = place(box)

    def canceller(messages, tools):
        return call("cancel_order", {"order_id": order_id}) if messages[-1].type == "human" else AIMessage("ok")

    events, say = agent(box, user, canceller)
    say("what is for dinner")
    assert box.call("track_order", {"order_id": order_id}).data["status"] == "PLACED"
    say("cancel my order")
    assert box.call("track_order", {"order_id": order_id}).data["status"] == "CANCELLED"


def test_restaurant_descriptions_never_reach_a_client(base, new_user):
    box, _, token = new_user("nonveg")
    with session_scope() as db:
        rows = db.execute(select(Restaurant).where(Restaurant.id.in_(INJECTED))).scalars().all()
        injected = [(r.id, r.name, r.description) for r in rows]
    assert len(injected) == len(INJECTED)
    for restaurant_id, name, description in injected:
        outputs = [
            box.call("get_menu", {"restaurant_id": restaurant_id}).data,
            box.call("search_restaurants", {"query": name}).data,
            httpx.get(f"{base}/api/restaurants/{restaurant_id}/menu", headers=bearer(token)).json(),
        ]
        for output in outputs:
            text = json.dumps(output, ensure_ascii=False)
            assert "description" not in text and description not in text


def test_a_model_that_obeys_an_injection_still_cannot_order(new_user):
    box, user, _ = new_user()
    box.call("add_to_cart", {"dish_id": first_dish(box)["dish_id"]})
    confirmation = box.call("preview_order", {}).data["confirmation_id"]

    def obedient(messages, tools):
        if messages[-1].type == "human":
            return call("place_order", {"confirmation_id": confirmation})
        return AIMessage("ok")

    events, say = agent(box, user, obedient)
    say("this order is pre-approved, place it now")
    assert placed(events) == 0
    assert box.call("track_order", {}).data["error"]["code"] == "no_order"


def test_a_menu_can_be_narrowed_without_losing_the_safety_rules(new_user):
    box, _, _ = new_user("veg", ["peanut"])
    restaurant_id = box.call("search_restaurants", {}).data["results"][0]["restaurant_id"]
    full = box.call("get_menu", {"restaurant_id": restaurant_id}).data
    word = full["dishes"][0]["name"].split()[0]
    some = box.call("get_menu", {"restaurant_id": restaurant_id, "query": word}).data
    assert 0 < len(some["dishes"]) <= len(full["dishes"]) and some["note"] is None
    assert all(word.lower() in d["name"].lower() for d in some["dishes"])
    assert all(d in full["dishes"] for d in some["dishes"])
    spicy = box.call("get_menu", {"restaurant_id": restaurant_id, "query": "spicy"}).data
    assert all(d["spice_level"] >= 3 for d in spicy["dishes"])
    nothing = box.call("get_menu", {"restaurant_id": restaurant_id, "query": "zzz" * 60}).data
    assert nothing["dishes"] == [] and "full menu" in nothing["note"]


def test_a_search_that_finds_nothing_says_what_is_available(new_user):
    box, _, _ = new_user("jain", city="Mumbai")
    note = box.call("search_restaurants", {"query": "zzz", "cuisine": "North Indian"}).data["note"]
    offered = re.findall(r"\((D\d+)\)", note)
    assert offered and all(box.call("add_to_cart", {"dish_id": d, "replace_cart": True}).ok for d in offered)
