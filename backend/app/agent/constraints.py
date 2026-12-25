"""Reads allergies and diet the user states in chat, so code can enforce them too."""

import re

ALIASES: list[tuple[str, list[str]]] = [
    (r"peanut|groundnut|mungfali", ["peanut"]),
    (r"tree[\s_-]?nut|cashew|almond|walnut|kaju|badam", ["tree_nut"]),
    (r"\bnuts?\b", ["peanut", "tree_nut"]),
    (r"dairy|milk|lactose|doodh", ["dairy"]),
    (r"gluten|wheat", ["gluten"]),
    (r"\bsoy|soya", ["soy"]),
    (r"\begg", ["egg"]),
    (r"shellfish|prawn|shrimp|crab|seafood", ["shellfish"]),
]
# Only the words right after an avoidance phrase, or right before "free" / "allergy".
PHRASES = re.compile(r"\b(?:allerg(?:ic|y) to|no|without|avoid)\s+([a-z_ -]{2,40})|([a-z_]+)[\s-](?:free|allergy)")


def stated_allergens(text: str) -> list[str]:
    found: dict[str, None] = {}
    for match in PHRASES.finditer(text.lower()):
        part = re.split(r"\b(?:under|below|and i|but|that|which)\b", match[1] or match[2])[0]
        for pattern, allergens in ALIASES:
            if re.search(pattern, part):
                found.update(dict.fromkeys(allergens))
    return list(found)


def stated_diet(text: str) -> str | None:
    t = text.lower()
    if re.search(r"\bjain\b", t):
        return "jain"
    if "eggetarian" in t:
        return "eggetarian"
    if re.search(r"\b(i am|i'm|im)\s+(a\s+)?(pure\s+)?veg(etarian)?\b|\bvegetarian\b|\bpure veg\b", t):
        return "veg"
    return None


def stated_minutes(text: str) -> int | None:
    """ "in 30 minutes", "within half an hour". The preview says so when the order will take longer."""
    t = text.lower()
    if re.search(r"\bhalf an hour\b|\baadhe ghante\b", t):
        return 30
    match = re.search(r"\b(\d{1,3})\s*-?\s*min", t)
    return int(match[1]) if match else None
