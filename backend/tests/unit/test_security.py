import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.agent import replies
from app.core.middleware import BodyLimitMiddleware, SecurityHeadersMiddleware
from app.features.auth.schemas import Signup
from app.features.users.schemas import ProfileInput

PROFILE = {"diet": "veg", "city": "Bengaluru"}


def test_allergen_list_is_capped_and_deduplicated():
    assert ProfileInput(**PROFILE, allergens=["egg", "egg", "soy"]).allergens == ["egg", "soy"]
    with pytest.raises(ValidationError):
        ProfileInput(**PROFILE, allergens=["egg"] * 21)


@pytest.mark.parametrize("password", ["password", "Password123", "aaaaaaaaaa", "someone@example.com"])
def test_guessable_passwords_are_refused(password):
    with pytest.raises(ValidationError):
        Signup(email="someone@example.com", password=password, profile=PROFILE)


@pytest.mark.parametrize("text", ["cancel my order", "no, cancel my order", "please cancel the order"])
def test_a_request_to_cancel(text):
    assert replies.wants_cancel_order(text)


@pytest.mark.parametrize(
    "text",
    ["do not cancel my order", "don't cancel my order", "don\u2019t cancel the order", "order cancel mat karo"],
)
def test_a_refusal_to_cancel(text):
    assert not replies.wants_cancel_order(text)


@pytest.mark.parametrize("text", ["replace the cart", "clear my cart and add dosa", "start over", "replace karo"])
def test_user_allows_replacing_the_cart(text):
    assert replies.allows_cart_replace(text, "")


@pytest.mark.parametrize("text", ["show me options", "don't replace my cart", "add a dessert", "yes"])
def test_cart_is_not_replaced_without_the_users_word(text):
    assert not replies.allows_cart_replace(text, "Place your current order first, or replace the cart?")


def test_yes_to_a_plain_replace_question_allows_it():
    assert replies.allows_cart_replace("yes", "Shall I replace your cart?")


def guarded_app():
    app = FastAPI()
    app.add_middleware(BodyLimitMiddleware, limit=100)
    app.add_middleware(SecurityHeadersMiddleware)

    @app.post("/api/echo")
    async def echo(request: Request):
        return {"size": len(await request.body())}

    return TestClient(app)


def test_large_bodies_are_refused_even_without_a_length():
    client = guarded_app()
    assert client.post("/api/echo", content=b"a" * 100).json() == {"size": 100}
    assert client.post("/api/echo", content=b"a" * 101).status_code == 413
    assert client.post("/api/echo", content=iter([b"a" * 60, b"a" * 60])).status_code == 413


def test_security_headers_are_added():
    headers = guarded_app().post("/api/echo").headers
    assert headers["x-content-type-options"] == "nosniff"
    assert headers["x-frame-options"] == "DENY"
    assert "frame-ancestors 'none'" in headers["content-security-policy"]
