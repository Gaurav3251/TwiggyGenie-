from typing import Literal

from pydantic import Field

from app.core.schemas import CamelModel


class CartLine(CamelModel):
    dish_id: str
    name: str
    quantity: int
    price: int
    line_total: int


class CartView(CamelModel):
    restaurant_id: str | None
    restaurant_name: str | None
    items: list[CartLine]
    total: int
    eta_minutes: int | None
    warnings: list[str]


class CartItemInput(CamelModel):
    dish_id: str
    quantity: int = Field(ge=0, le=50)
    mode: Literal["add", "set"] = "add"
    replace_cart: bool = False
