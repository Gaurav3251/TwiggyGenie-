"""Reads allergies and diet the user states in chat, so code can enforce them too."""

import re

from app.agent.hindi import romanise

ALIASES: list[tuple[str, list[str]]] = [
    (r"peanut|groundnut|mungfali", ["peanut"]),
    (r"tree[\s_-]?nut|cashew|almond|walnut|kaju|badam|akhrot", ["tree_nut"]),
    (r"\bnuts?\b", ["peanut", "tree_nut"]),
    (r"dairy|milk|lactose|doodh", ["dairy"]),
    (r"gluten|wheat", ["gluten"]),
    (r"\bsoy|soya", ["soy"]),
    (r"\begg|\band[ae]\b", ["egg"]),
    (r"shellfish|prawn|shrimp|crab|seafood|jhinga", ["shellfish"]),
]
# Only the words right after an avoidance phrase, or right before "free" / "allergy".
PHRASES = re.compile(r"\b(?:allerg(?:ic|y) to|no|without|avoid)\s+([a-z_ -]{2,40})|([a-z_]+)[\s-](?:free|allergy)")
# Hindi puts the word first: "mungfali se allergy hai", "bina mungfali ke", "mungfali nahi chahiye".
HINDI_PHRASES = re.compile(
    r"([a-z]+(?: aur [a-z]+)?) (?:se (?:mujhe )?allerg|ke bina\b|nahi\b|mat\b)|\bbina ([a-z]+(?: aur [a-z]+)?)"
)
VEGETARIAN = re.compile(
    r"\b(?:i am|i'm|im)\s+(?:a\s+)?(?:pure\s+)?veg(?:etarian)?\b|\bpure veg\b|\bshakahari\b"
    r"|(?<!non[ -])\b(?:vegetarian\b|veg (?:hoon|hu|hun)\b)"
)


def stated_allergens(text: str) -> list[str]:
    found: dict[str, None] = {}
    said = romanise(text).lower().replace("और", "aur")
    for match in [*PHRASES.finditer(said), *HINDI_PHRASES.finditer(said)]:
        part = re.split(r"\b(?:under|below|and i|but|that|which)\b", match[1] or match[2])[0]
        for pattern, allergens in ALIASES:
            if re.search(pattern, part):
                found.update(dict.fromkeys(allergens))
    return list(found)


def stated_diet(text: str) -> str | None:
    t = romanise(text).lower()
    if re.search(r"\bjain\b", t):
        return "jain"
    if "eggetarian" in t:
        return "eggetarian"
    if VEGETARIAN.search(t):
        return "veg"
    return None


def stated_minutes(text: str) -> int | None:
    """ "in 30 minutes", "within half an hour". The preview says so when the order will take longer."""
    t = romanise(text).lower()
    if re.search(r"\bhalf an hour\b|\baadhe ghante\b", t):
        return 30
    match = re.search(r"\b(\d{1,3})\s*-?\s*min", t)
    return int(match[1]) if match else None
