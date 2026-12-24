"""Imports every model so Base.metadata is complete (used by migrations)."""

from app.agent.models import ChatUsage
from app.core.database import Base
from app.features.auth.models import ApiToken
from app.features.cart.models import CartItem
from app.features.catalog.models import Dish, Restaurant
from app.features.limits.models import RateCounter
from app.features.orders.models import Confirmation, Order
from app.features.users.models import User

__all__ = [
    "ApiToken",
    "Base",
    "CartItem",
    "ChatUsage",
    "Confirmation",
    "Dish",
    "Order",
    "RateCounter",
    "Restaurant",
    "User",
]
