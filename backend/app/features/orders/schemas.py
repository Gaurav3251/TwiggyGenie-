from pydantic import BaseModel

from app.core.schemas import CamelModel
from app.core.types import OrderStatus
from app.features.cart.schemas import CartLine, CartView


class OrderView(CamelModel):
    order_id: str
    restaurant_name: str
    status: OrderStatus
    items: list[CartLine]
    total: int
    address: str
    placed_at: str
    eta_minutes: int


class PlaceOrderInput(CamelModel):
    confirmation_id: str
    confirm_large_order: bool = False


class PreviewView(BaseModel):
    """MCP and REST share this shape; its own keys are snake_case."""

    confirmation_id: str
    expires_at: str
    cart: CartView
    delivery_address: str
    requires_large_order_confirmation: bool
