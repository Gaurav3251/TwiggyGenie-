"""Diet and allergen rules. Pure functions: every safety decision goes through here."""

from collections.abc import Sequence
from typing import Protocol


class FoodTags(Protocol):
    name: str
    veg_type: str
    jain_friendly: bool
    allergens: list[str]


def diet_allows(diet: str, dish: FoodTags) -> bool:
    match diet:
        case "jain":
            return dish.veg_type == "veg" and dish.jain_friendly
        case "veg":
            return dish.veg_type == "veg"
        case "eggetarian":
            return dish.veg_type != "nonveg"
        case "nonveg":
            return True
    return False


def violation(diet: str, allergens: Sequence[str], dish: FoodTags) -> str | None:
    """Why this dish must not be served to this person, or None when it is safe."""
    hits = [a for a in allergens if a in dish.allergens]
    if hits:
        return f"{dish.name} contains {', '.join(hits)}, which you are allergic to"
    if not diet_allows(diet, dish):
        return f"{dish.name} does not fit a {diet} diet"
    return None
