from typing import Annotated, Literal, get_args

from pydantic import AfterValidator, Field

Diet = Literal["veg", "jain", "eggetarian", "nonveg"]
Allergen = Literal["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"]
City = Literal["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"]
OrderStatus = Literal["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]

ALLERGENS: tuple[str, ...] = get_args(Allergen)

# A list from a client is capped and de-duplicated: every dish is checked against each entry.
UniqueAllergens = Annotated[list[Allergen], Field(max_length=20), AfterValidator(lambda v: list(dict.fromkeys(v)))]

# Orders above this total need an extra, explicit confirmation.
LARGE_ORDER_LIMIT = 2000
