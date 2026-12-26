from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest

from app.agent.constraints import stated_allergens, stated_diet
from app.agent.replies import is_no, is_yes
from app.features.catalog.delivery import eta_minutes, is_within_hours
from app.features.catalog.rules import diet_allows, violation
from app.features.orders.lifecycle import can_cancel, order_status

PANEER = SimpleNamespace(name="Paneer", veg_type="veg", jain_friendly=False, allergens=["dairy", "tree_nut"])
OMELETTE = SimpleNamespace(name="Omelette", veg_type="egg", jain_friendly=False, allergens=["egg"])


def test_diet_and_allergens():
    assert not diet_allows("veg", OMELETTE)
    assert diet_allows("eggetarian", OMELETTE)
    assert not diet_allows("jain", PANEER)
    assert "tree_nut" in violation("veg", ["tree_nut"], PANEER)
    assert violation("veg", ["soy"], PANEER) is None


def test_eta_adds_travel_to_prep():
    assert eta_minutes(15, 12.97, 77.6, 12.97, 77.6) == 15
    assert eta_minutes(15, 12.97, 77.6, 13.02, 77.6) > 30


@pytest.mark.parametrize(
    ("hours", "utc_hour", "expected"),
    [("18:00-02:00", 19, True), ("18:00-02:00", 6, False), ("10:00-23:00", 6, True)],
)
def test_hours_in_ist(hours, utc_hour, expected):
    assert is_within_hours(hours, datetime(2026, 1, 1, utc_hour, tzinfo=UTC)) is expected


def test_order_lifecycle():
    t0 = datetime(2026, 1, 1, tzinfo=UTC)
    states = [order_status(t0, None, 60, t0 + timedelta(seconds=s)) for s in (0, 60, 120, 180, 240, 9999)]
    assert states == ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "DELIVERED"]
    assert order_status(t0, t0, 60) == "CANCELLED"
    assert not can_cancel("OUT_FOR_DELIVERY")


@pytest.mark.parametrize(
    "text",
    [
        *("yes", "Yes!", "yes, place it", "haan", "ok", "yup", "yeah sure", "order it", "yes thanks", "👍", "yes 👍🏽"),
        *("yes, I confirm", "I confirm", "yes, I confirm the large order", "Yes, I’m sure", "ok, place the order now"),
        *("haan bhai", "haan ji, order kar do", "ji haan"),
    ],
)
def test_yes(text):
    assert is_yes(text)


@pytest.mark.parametrize(
    "text",
    [
        *("yes but make it two", "no", "maybe", "add one more", "ok no", "yes?", "ok wait", "yes, the large one", ""),
        *("order two", "order it with less spice", "confirm the address first", "ha ha", "ok thanks", "please", "now"),
        *("don't place the order", "do not order it", "haan par do kar do", "yes and add a coke", "👎", "the order"),
    ],
)
def test_not_yes(text):
    assert not is_yes(text)


def test_no():
    assert is_no("No thanks")


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("order something spicy, no peanuts", ["peanut"]),
        ("chinese food, I am allergic to soy", ["soy"]),
        ("a vegetarian dinner without dairy under 350", ["dairy"]),
        ("jain food, gluten free", ["gluten"]),
        ("I want prawn curry", []),
        ("paneer biryani please", []),
    ],
)
def test_stated_allergens(text, expected):
    assert stated_allergens(text) == expected


def test_stated_diet():
    assert stated_diet("I am vegetarian") == "veg"
    assert stated_diet("jain lunch") == "jain"
    assert stated_diet("chicken please") is None
