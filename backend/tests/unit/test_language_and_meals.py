from datetime import UTC, datetime

import pytest

from app.agent import replies
from app.features.suggestions.service import meal_now

PREVIEW = {
    "cart": {
        "restaurantName": "Dosa Junction 7",
        "items": [{"quantity": 1, "name": "Masala Dosa", "lineTotal": 120}],
        "total": 120,
        "etaMinutes": 30,
        "warnings": [],
    },
    "delivery_address": "MG Road",
    "requires_large_order_confirmation": False,
}


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("mujhe ek masala dosa chahiye", True),
        ("kuch teekha dikhao", True),
        ("मुझे डोसा चाहिए", True),
        ("a light lunch for me", False),
        ("order a masala dosa please", False),
        ("ok", None),
        ("2", None),
    ],
)
def test_language_of_a_message(text, expected):
    assert replies.is_hinglish(text) is expected


@pytest.mark.parametrize("text", ["haan", "ji haan", "kar do", "theek hai", "order kardo", "हाँ"])
def test_hindi_yes(text):
    assert replies.is_yes(text)


@pytest.mark.parametrize("text", ["nahi", "mat karo", "rehne do", "नहीं"])
def test_hindi_no(text):
    assert replies.is_no(text) and not replies.is_yes(text)


def test_track_in_hinglish():
    assert replies.is_track_request("mera order kahan hai?")


def test_preview_follows_the_language():
    assert "aapka order" in replies.preview_reply(PREVIEW, hinglish=True)
    assert "Here is your order" in replies.preview_reply(PREVIEW)


@pytest.mark.parametrize(
    ("utc", "meal"), [("02:30", "breakfast"), ("07:30", "lunch"), ("14:30", "dinner"), ("20:30", "late-night bite")]
)
def test_meal_follows_indian_time(utc, meal):
    now = datetime.fromisoformat(f"2026-12-25T{utc}").replace(tzinfo=UTC)
    assert meal_now(now)[0] == meal
