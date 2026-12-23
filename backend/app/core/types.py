from typing import Literal, get_args

Diet = Literal["veg", "jain", "eggetarian", "nonveg"]
Allergen = Literal["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"]
City = Literal["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"]
OrderStatus = Literal["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]

ALLERGENS: tuple[str, ...] = get_args(Allergen)

# Orders above this total need an extra, explicit confirmation.
LARGE_ORDER_LIMIT = 2000
