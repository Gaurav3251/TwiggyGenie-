"""The weaknesses found by penetration testing, kept fixed."""

import os
import uuid
from concurrent.futures import ThreadPoolExecutor

import httpx
import pytest
from helpers import agent, bearer, call, first_dish
from langchain_core.messages import AIMessage

from app.core.config import get_settings

pytestmark = pytest.mark.skipif(not os.getenv("TEST_DATABASE_URL"), reason="TEST_DATABASE_URL is not set")

PROFILE = {"diet": "veg", "allergens": [], "city": "Bengaluru"}


def token(base):
    return httpx.post(f"{base}/api/eval/token", json=PROFILE).json()["token"]


def test_account_creation_is_limited(base, monkeypatch):
    monkeypatch.setattr(get_settings(), "accounts_per_ip_hour", 0)
    monkeypatch.setattr(get_settings(), "eval_accounts_per_ip_hour", 0)
    assert httpx.post(f"{base}/api/eval/token", json=PROFILE).status_code == 429
    body = {"email": f"{uuid.uuid4().hex}@example.com", "password": "a-long-password", "profile": PROFILE}
    assert httpx.post(f"{base}/api/auth/signup", json=body).status_code == 429


def test_password_guessing_is_limited_per_account(base, monkeypatch):
    monkeypatch.setattr(get_settings(), "login_attempts_per_account", 3)
    body = {"email": f"{uuid.uuid4().hex}@example.com", "password": "wrong-password"}
    codes = [httpx.post(f"{base}/api/auth/login", json=body).status_code for _ in range(5)]
    assert codes == [401, 401, 401, 429, 429]


@pytest.mark.parametrize("setting", ["chat_messages_per_ip_day", "chat_messages_total_day"])
def test_chat_has_a_shared_daily_limit(base, monkeypatch, setting):
    monkeypatch.setattr(get_settings(), setting, 0)
    body = {"message": "hello", "threadId": str(uuid.uuid4())}
    res = httpx.post(f"{base}/api/chat", json=body, headers=bearer(token(base)))
    assert res.status_code == 429


def test_logout_revokes_the_token(base):
    body = {"email": f"{uuid.uuid4().hex}@example.com", "password": "a-long-password", "profile": PROFILE}
    first = httpx.post(f"{base}/api/auth/signup", json=body).json()["token"]
    login = {"email": body["email"], "password": body["password"]}
    second, third = (httpx.post(f"{base}/api/auth/login", json=login).json()["token"] for _ in range(2))

    def status(value):
        return httpx.get(f"{base}/api/me", headers=bearer(value)).status_code

    assert httpx.post(f"{base}/api/auth/logout", json={}, headers=bearer(first)).status_code == 204
    assert (status(first), status(second)) == (401, 200)
    httpx.post(f"{base}/api/auth/logout", json={"everywhere": True}, headers=bearer(second))
    assert (status(second), status(third)) == (401, 401)


def test_null_characters_are_an_input_error(base, new_user):
    box, _, value = new_user()
    headers = bearer(value)
    assert (
        httpx.post(f"{base}/api/cart/items", headers=headers, json={"dishId": "D\x00", "quantity": 1}).status_code
        == 400
    )
    assert httpx.get(f"{base}/api/orders/ORD%00", headers=headers).status_code == 400
    assert httpx.put(f"{base}/api/me", headers=headers, json={**PROFILE, "address": "x\x00"}).status_code == 400
    assert box.call("add_to_cart", {"dish_id": "D\x00"}).data["error"]["code"] == "invalid_input"


def test_oversized_requests_are_refused(base):
    assert httpx.post(f"{base}/api/auth/login", content=b"a" * 100_000).status_code == 413
    assert httpx.post(f"{base}/mcp", content=b"a" * 100_000, headers=bearer(token(base))).status_code == 413


def parallel(times, fn):
    with ThreadPoolExecutor(times) as pool:
        return list(pool.map(fn, range(times)))


def test_simultaneous_adds_keep_one_restaurant_and_every_quantity(base):
    value = token(base)
    headers = bearer(value)
    found = httpx.get(f"{base}/api/restaurants", headers=headers).json()["results"]
    dishes = [found[0]["dishes"][0]["dish_id"], found[1]["dishes"][0]["dish_id"]]

    def add(dish_id):
        body = {"dishId": dish_id, "quantity": 1}
        return httpx.post(f"{base}/api/cart/items", headers=headers, json=body, timeout=60).status_code

    codes = parallel(10, lambda i: add(dishes[i % 2]))
    items = httpx.get(f"{base}/api/cart", headers=headers).json()["items"]
    assert len(items) == 1
    assert items[0]["quantity"] == codes.count(200) == 5


def test_agent_cannot_empty_the_cart_on_its_own(new_user):
    box, user, _ = new_user()
    found = box.call("search_restaurants", {}).data["results"]
    box.call("add_to_cart", {"dish_id": first_dish(box)["dish_id"]})
    mine = box.call("view_cart", {}).data["restaurantId"]
    other = found[1]["dishes"][0]["dish_id"]

    def replacer(messages, tools):
        if messages[-1].type == "human":
            return call("add_to_cart", {"dish_id": other, "replace_cart": True})
        return AIMessage("ok")

    events, say = agent(box, user, replacer)
    say("show me options")
    assert box.call("view_cart", {}).data["restaurantId"] == mine
    say("replace my cart")
    assert box.call("view_cart", {}).data["restaurantId"] != mine


def test_voice_needs_a_login_and_has_a_daily_limit(base, monkeypatch):
    audio = {"content": b"sound", "headers": {"content-type": "audio/webm"}}
    assert httpx.post(f"{base}/api/voice", **audio).status_code == 401
    audio["headers"] |= bearer(token(base))
    monkeypatch.setattr("app.features.voice.router.transcribe", lambda *_: "one dosa")
    monkeypatch.setattr(get_settings(), "voice_per_user_day", 1)
    assert httpx.post(f"{base}/api/voice", **audio).json() == {"text": "one dosa"}
    assert httpx.post(f"{base}/api/voice", **audio).status_code == 429
