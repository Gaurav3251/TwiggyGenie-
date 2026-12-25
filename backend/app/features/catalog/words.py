"""Turns everyday words in a search into filters. "something teekha for dinner" names no dish, only a taste."""

import re

from app.features.catalog.schemas import SearchInput

_FILLER = set(
    "a an and or any the some something anything nice good light tasty best cheap my me i we want need order get "
    "please for with of in to near nearby food foods dish dishes meal meals item items option options eat eating "
    "main course breakfast lunch dinner supper snack snacks khana kuch accha acha chahiye do aur ka ki ke".split()
)
_SPICY = {"spicy", "teekha", "tikha", "teekhi", "chatpata"}
_MILD = {"mild", "bland"}
_SWEET = {"sweet", "sweets", "meetha", "meethi", "mithai", "dessert", "desserts"}
_VEG = {"vegetarian"}


def understand(query: SearchInput) -> tuple[list[str], SearchInput]:
    """The words that must match a dish, and the filters with tastes added. Explicit filters always win."""
    words = [w for w in re.split(r"[^a-z0-9]+", (query.query or "").lower()) if w]
    terms = [w for w in words if w not in _FILLER | _SPICY | _MILD | _VEG]
    said = set(words)
    extra: dict = {}
    if said & _SPICY and query.min_spice is None:
        extra["min_spice"] = 3
    if said & _MILD and query.max_spice is None:
        extra["max_spice"] = 1
    if said & _VEG:
        extra["veg_only"] = True
    if terms and set(terms) <= _SWEET:  # but "Sweet Express" is a restaurant
        terms = []
        extra["cuisine"] = query.cuisine or "Desserts"
    return terms, query.model_copy(update=extra)
