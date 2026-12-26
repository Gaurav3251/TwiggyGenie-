"""Past orders, suggestions, group orders and password reset."""

import os
import uuid

import httpx
import pytest
from helpers import agent, bearer, call, first_dish, placed
from langchain_core.messages import AIMessage

from app.agent.memory import remember
from app.core.database import session_scope
from app.core.errors import AppError
from app.integrations.email import smtp
from app.integrations.mcp_client.toolbox import connect

pytestmark = pytest.mark.skipif(not os.getenv("TEST_DATABASE_URL"), reason="TEST_DATABASE_URL is not set")


def order(box, dish_id, quantity=1):
    box.call("add_to_cart", {"dish_id": dish_id, "quantity": quantity})
    confirmation = box.call("preview_order", {}).data["confirmation_id"]
    return box.call("place_order", {"confirmation_id": confirmation}).data["orderId"]


def test_usual_is_the_most_repeated_safe_basket(base, new_user):
    box, user, token = new_user("nonveg", city="Chennai")
    chicken = first_dish(box, query="chicken")["dish_id"]
    veg = first_dish(box, veg_only=True)["dish_id"]
    for dish_id in (chicken, chicken, veg):
        order(box, dish_id)

    def usual():
        return httpx.get(f"{base}/api/orders/usual", headers=bearer(token)).json()

    assert (usual()[0]["items"][0]["dishId"], usual()[0]["times"]) == (chicken, 2)
    with session_scope() as db:
        assert chicken in remember(db, user)

    profile = {"diet": "veg", "allergens": [], "city": "Chennai"}
    httpx.put(f"{base}/api/me", json=profile, headers=bearer(token))
    assert [u["items"][0]["dishId"] for u in usual()] == [veg]


def test_suggestions_follow_diet_and_budget(base):
    profile = {"diet": "jain", "allergens": ["dairy"], "city": "Mumbai", "budget": 300}
    token = httpx.post(f"{base}/api/eval/token", json=profile).json()["token"]
    data = httpx.get(f"{base}/api/suggestions", headers=bearer(token)).json()
    assert data["headline"] and 1 <= len(data["dishes"]) <= 3
    assert all(d["price"] <= 300 and d["vegType"] == "veg" for d in data["dishes"])


@pytest.mark.parametrize("diet", ["veg", "jain", "eggetarian", "nonveg"])
def test_example_requests_suit_the_diet(base, diet):
    profile = {"diet": diet, "allergens": [], "city": "Chennai"}
    token = httpx.post(f"{base}/api/eval/token", json=profile).json()["token"]
    examples = httpx.get(f"{base}/api/suggestions", headers=bearer(token)).json()["examples"]
    assert examples
    if diet != "nonveg":
        meat = ("chicken", "mutton", "fish", "prawn", "keema", "egg", "rogan")
        assert not any(word in e.lower() for e in examples for word in (meat if diet != "eggetarian" else meat[:5]))


@pytest.fixture
def group(base, new_user):
    box, _, token = new_user("veg", ["peanut"])
    place = box.call("search_restaurants", {}).data["results"][0]
    body = {"restaurantId": place["restaurant_id"]}
    started = httpx.post(f"{base}/api/groups", json=body, headers=bearer(token)).json()
    return box, token, place, f"{base}/api/groups/{started['code']}"


def test_friends_add_and_the_host_collects(base, group):
    box, token, place, url = group
    dish = place["dishes"][0]["dish_id"]
    for guest in ("Asha", "Ravi"):
        assert httpx.post(f"{url}/items", json={"guest": guest, "dishId": dish, "quantity": 2}).status_code == 201
    assert box.call("view_cart", {}).data["items"] == []

    collected = httpx.post(f"{url}/collect", json={}, headers=bearer(token)).json()
    assert collected["cart"]["items"][0]["quantity"] == 4
    assert httpx.post(f"{url}/items", json={"guest": "Late", "dishId": dish}).status_code == 409
    assert httpx.post(f"{url}/collect", json={}, headers=bearer(token)).status_code == 409


def test_group_link_reveals_nothing_and_keeps_the_hosts_rules(base, group, new_user):
    _, _, place, url = group
    shown = httpx.get(url).json()
    assert not {"email", "address", "allergens", "hostId"} & shown.keys()
    assert all("peanut" not in d["allergens"] and d["veg_type"] == "veg" for d in shown["dishes"])

    meat, _, stranger = new_user("nonveg")
    chicken = first_dish(meat, query="chicken")["dish_id"]
    assert httpx.post(f"{url}/items", json={"guest": "X", "dishId": chicken}).status_code == 422
    assert httpx.post(f"{url}/collect", json={}, headers=bearer(stranger)).status_code == 404
    assert httpx.post(f"{url}/close", headers=bearer(stranger)).status_code == 404


def test_group_limits_and_removal(group):
    _, _, place, url = group
    dish = place["dishes"][0]["dish_id"]
    codes = [httpx.post(f"{url}/items", json={"guest": "A", "dishId": dish, "quantity": 10}) for _ in range(6)]
    assert [r.status_code for r in codes] == [201] * 5 + [400]
    mine = codes[0].json()
    refused = httpx.delete(f"{url}/items/{mine['id']}", headers={"X-Item-Key": "wrong"})
    assert refused.status_code == 404
    assert len(httpx.get(url).json()["items"]) == 5
    httpx.delete(f"{url}/items/{mine['id']}", headers={"X-Item-Key": mine["key"]})
    assert len(httpx.get(url).json()["items"]) == 4
    assert httpx.post(f"{url}/items", json={"guest": "  \x00 ", "dishId": dish}).status_code == 400


def test_password_reset_without_email_set_up(base):
    res = httpx.post(f"{base}/api/auth/forgot", json={"email": "someone@example.com"})
    assert res.json()["error"]["code"] == "email_not_set_up"


def test_password_reset(base, monkeypatch):
    sent = []
    monkeypatch.setattr(smtp, "is_configured", lambda: True)
    monkeypatch.setattr(smtp, "send", lambda to, subject, body: sent.append((to, body)))
    email = f"{uuid.uuid4().hex}@example.com"
    profile = {"diet": "veg", "allergens": [], "city": "Pune"}
    body = {"email": email, "password": "the-old-password", "profile": profile}
    token = httpx.post(f"{base}/api/auth/signup", json=body).json()["token"]

    known = httpx.post(f"{base}/api/auth/forgot", json={"email": email}, headers={"Host": "evil.example"})
    unknown = httpx.post(f"{base}/api/auth/forgot", json={"email": "x" + email})
    assert (known.status_code, known.json()) == (unknown.status_code, unknown.json())
    assert [to for to, _ in sent] == [email]
    assert "evil.example" not in sent[0][1]

    link_token = sent[0][1].split("#")[1].split()[0]
    new = {"token": link_token, "password": "the-new-password"}
    assert httpx.post(f"{base}/api/auth/reset", json={**new, "token": "made-up"}).status_code == 400
    assert httpx.post(f"{base}/api/auth/reset", json=new).status_code == 204
    assert httpx.post(f"{base}/api/auth/reset", json=new).status_code == 400
    assert httpx.get(f"{base}/api/me", headers=bearer(token)).status_code == 401

    def login(password):
        return httpx.post(f"{base}/api/auth/login", json={"email": email, "password": password}).status_code

    assert (login("the-old-password"), login("the-new-password")) == (401, 200)


def test_agent_answers_hinglish_in_hinglish(new_user):
    box, user, _ = new_user()
    dish = first_dish(box)["dish_id"]

    def model(messages, tools):
        if messages[-1].type == "human":
            return call("add_to_cart", {"dish_id": dish})
        return call("preview_order", {}) if messages[-1].name == "add_to_cart" else AIMessage("ok")

    events, say = agent(box, user, model)
    say("mujhe dosa chahiye")
    say("haan")
    replies = [e["text"] for e in events if e["type"] == "message"]
    assert "aapka order" in replies[0] and "ho gaya" in replies[1]


def test_search_explains_an_empty_result_and_finds_two_dishes(new_user):
    box, *_ = new_user("veg", city="Hyderabad")
    slow = box.call("search_restaurants", {"query": "paneer", "max_eta_minutes": 1}).data
    assert slow["results"] == [] and "Nothing within 1 minutes. Closest" in slow["note"]
    assert "Sold: paneer. Not sold: dal" in box.call("search_restaurants", {"query": "paneer and dal"}).data["note"]
    box, *_ = new_user("veg", city="Delhi")
    both = box.call("search_restaurants", {"query": "paneer and dal"}).data["results"][0]
    names = [d["name"].lower() for d in both["dishes"]]
    assert any("paneer" in n for n in names) and any("dal" in n for n in names)
    mild = box.call("search_restaurants", {"max_spice": 1}).data["results"]
    assert mild and all(d["spice_level"] <= 1 for r in mild for d in r["dishes"])


def test_a_busy_assistant_says_so(base, new_user):
    _, user, token = new_user("veg")

    def busy(messages, tools):
        raise AppError("llm_unavailable", "The assistant is busy right now.", 503)

    with pytest.raises(AppError, match="busy"), connect(f"{base}/mcp", token) as own_box:
        agent(own_box, user, busy)[1]("order idli")


def test_a_changed_cart_always_gets_a_real_preview(new_user):
    """Even when the model writes its own summary instead of calling preview_order."""
    box, user, *_ = new_user("veg")
    dish = box.call("search_restaurants", {}).data["results"][0]["dishes"][0]["dish_id"]

    def model(messages, tools):
        if messages[-1].type == "human":
            return call("add_to_cart", {"dish_id": dish})
        return AIMessage('Here is your order. Reply "yes" to place it.')

    events, say = agent(box, user, model)
    say("add that dish")
    assert [e["name"] for e in events if e["type"] == "tool_start"] == ["add_to_cart", "preview_order"]
    assert [e["type"] for e in events].count("message") == 1 and events[-1]["type"] == "awaiting_confirmation"
    say("yes, I confirm")
    assert placed(events) == 1


def test_messages_people_can_read(new_user, base):
    profile = {"diet": "veg", "allergens": [], "city": "Pune"}
    body = {"email": "someone@example.com", "password": "password123", "profile": profile}
    error = httpx.post(f"{base}/api/auth/signup", json=body).json()["error"]
    assert error["message"] == "That password is too easy to guess"
    box, *_ = new_user("veg")
    long = box.call("search_restaurants", {"query": "x" * 200})
    assert not long.ok and "at most 80 characters" in long.data["error"]["message"]
