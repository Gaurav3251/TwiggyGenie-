from typing import Literal

from pydantic import BaseModel, Field

from app.core.types import Diet, UniqueAllergens


class SearchInput(BaseModel):
    query: str | None = Field(default=None, max_length=80)
    cuisine: str | None = Field(default=None, max_length=40)
    veg_only: bool | None = None
    min_spice: int | None = Field(default=None, ge=0, le=5)
    max_spice: int | None = Field(default=None, ge=0, le=5)
    max_price: float | None = Field(default=None, gt=0)
    min_rating: float | None = Field(default=None, ge=0, le=5)
    max_eta_minutes: float | None = Field(default=None, gt=0)
    diet: Diet | None = None
    exclude_allergens: UniqueAllergens | None = None


class BrowseInput(SearchInput):
    """The web app can show more than an assistant should read."""

    limit: int = Field(default=5, ge=1, le=30)


class DishView(BaseModel):
    dish_id: str
    name: str
    price: int
    veg_type: Literal["veg", "egg", "nonveg"]
    spice_level: int
    allergens: list[str]


class RestaurantMatch(BaseModel):
    restaurant_id: str
    name: str
    cuisine: str
    rating: float
    eta_minutes: int
    dishes: list[DishView]


class SearchResult(BaseModel):
    results: list[RestaurantMatch]
    total_restaurants: int
    note: str | None = None


class MenuView(BaseModel):
    restaurant_id: str
    name: str
    city: str
    cuisine: str
    rating: float
    open: bool
    delivers_to_you: bool
    dishes: list[DishView]
    hidden_unsafe_dishes: int
    note: str | None = None
