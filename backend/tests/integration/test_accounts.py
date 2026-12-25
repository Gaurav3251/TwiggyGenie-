"""Sign-up, login, profile, and keeping users apart."""

import os
import uuid

import httpx
import pytest
from helpers import bearer, code, first_dish

pytestmark = pytest.mark.skipif(not os.getenv("TEST_DATABASE_URL"), reason="TEST_DATABASE_URL is not set")

PROFILE = {"diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 500}


def signup(base, email, password="a-long-password", profile=PROFILE):
    return httpx.post(f"{base}/api/auth/signup", json={"email": email, "password": password, "profile": profile})


def new_email():
    return f"user-{uuid.uuid4()}@example.com"


def test_signup_then_login(base):
    email = new_email()
    created = signup(base, email)
    assert created.status_code == 201
    assert "password" not in created.text

    res = httpx.post(f"{base}/api/auth/login", json={"email": email.upper(), "password": "a-long-password"})
    assert res.status_code == 200
    me = httpx.get(f"{base}/api/me", headers=bearer(res.json()["token"])).json()
    assert me["email"] == email and me["diet"] == "veg"


def test_bad_accounts_are_refused(base):
    email = new_email()
    assert signup(base, email).status_code == 201
    assert signup(base, email).json()["error"]["code"] == "email_taken"
    assert signup(base, new_email(), password="short").is_client_error
    assert signup(base, new_email(), profile={**PROFILE, "diet": "anything"}).is_client_error
    for body in ({"email": email, "password": "wrong-password"}, {"email": new_email(), "password": "wrong-password"}):
        res = httpx.post(f"{base}/api/auth/login", json=body)
        assert res.status_code == 401 and res.json()["error"]["code"] == "bad_credentials"


@pytest.mark.parametrize("path", ["/api/me", "/api/cart", "/api/orders", "/api/restaurants"])
def test_protected_routes_need_a_valid_token(base, path):
    assert httpx.get(f"{base}{path}").status_code == 401
    assert httpx.get(f"{base}{path}", headers=bearer("made-up")).status_code == 401


def test_profile_change_applies_to_the_cart_rules(base, new_user):
    box, _, token = new_user("nonveg", city="Chennai")
    chicken = first_dish(box, query="chicken")
    update = {"diet": "veg", "allergens": [], "city": "Chennai", "budget": 300}
    res = httpx.put(f"{base}/api/me", json=update, headers=bearer(token))
    assert res.status_code == 200 and res.json()["diet"] == "veg"
    assert code(box.call("add_to_cart", {"dish_id": chicken["dish_id"]})) == "unsafe_dish"


def test_a_cart_from_another_city_is_explained_and_cannot_be_ordered(base, new_user):
    box, _, token = new_user("nonveg", city="Pune")
    box.call("add_to_cart", {"dish_id": first_dish(box)["dish_id"], "quantity": 1})
    before = box.call("preview_order", {}).data
    assert before["cart"]["problem"] is None and before["cart"]["etaMinutes"] < 120

    def move(city):
        profile = {"diet": "nonveg", "allergens": [], "city": city}
        httpx.put(f"{base}/api/me", json=profile, headers=bearer(token)).raise_for_status()
        return httpx.get(f"{base}/api/cart", headers=bearer(token)).json()

    cart = move("Bengaluru")
    assert cart["etaMinutes"] is None and "delivers in Pune, not Bengaluru" in cart["problem"]
    assert len(cart["items"]) == 1
    assert code(box.call("preview_order", {})) == "wrong_city"
    assert code(box.call("place_order", {"confirmation_id": before["confirmation_id"]})) == "wrong_city"

    back = move("Pune")
    assert back["problem"] is None and back["etaMinutes"] == before["cart"]["etaMinutes"]


def test_users_cannot_see_or_change_each_other(base, new_user):
    owner, _, owner_token = new_user()
    other, _, other_token = new_user()
    owner.call("add_to_cart", {"dish_id": first_dish(owner)["dish_id"]})
    assert other.call("view_cart", {}).data["items"] == []
    assert httpx.get(f"{base}/api/cart", headers=bearer(other_token)).json()["items"] == []

    confirmation = owner.call("preview_order", {}).data["confirmation_id"]
    order_id = owner.call("place_order", {"confirmation_id": confirmation}).data["orderId"]

    assert httpx.get(f"{base}/api/orders", headers=bearer(other_token)).json() == []
    assert httpx.get(f"{base}/api/orders/{order_id}", headers=bearer(other_token)).status_code == 404
    assert httpx.get(f"{base}/api/orders/{order_id}/stream", headers=bearer(other_token)).status_code == 404
    assert not other.call("cancel_order", {"order_id": order_id}).ok
    assert httpx.post(f"{base}/api/orders/{order_id}/cancel", headers=bearer(other_token)).status_code == 404
    mine = httpx.get(f"{base}/api/orders/{order_id}", headers=bearer(owner_token)).json()
    assert mine["status"] == "PLACED"
