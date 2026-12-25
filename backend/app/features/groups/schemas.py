from pydantic import Field, field_validator

from app.core.schemas import CamelModel
from app.features.cart.schemas import CartView
from app.features.catalog.schemas import DishView


class StartGroup(CamelModel):
    restaurant_id: str


class CollectGroup(CamelModel):
    replace_cart: bool = False


class AddGroupItem(CamelModel):
    guest: str = Field(max_length=30)
    dish_id: str
    quantity: int = Field(default=1, ge=1, le=10)

    @field_validator("guest")
    @classmethod
    def printable_name(cls, value: str) -> str:
        name = "".join(c for c in value if c.isprintable()).strip()
        if not name:
            raise ValueError("Please enter your name")
        return name


class GroupItemView(CamelModel):
    id: int
    guest: str
    name: str
    quantity: int
    line_total: int


class GroupView(CamelModel):
    code: str
    restaurant_id: str
    restaurant_name: str
    open: bool
    expires_at: str
    items: list[GroupItemView]
    total: int


class GuestGroupView(GroupView):
    dishes: list[DishView]


class AddedItem(CamelModel):
    id: int
    key: str


class CollectedCart(CamelModel):
    cart: CartView
    skipped: list[str]
