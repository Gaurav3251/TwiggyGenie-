from pydantic import Field, computed_field

from app.core.schemas import CamelModel
from app.core.types import Allergen, City, Diet, UniqueAllergens
from app.features.users.areas import AREAS


class ProfileInput(CamelModel):
    diet: Diet
    allergens: UniqueAllergens = []
    city: City
    budget: int | None = Field(default=None, gt=0, le=100_000)
    area: str | None = None
    address: str | None = Field(default=None, max_length=200)


class UserView(CamelModel):
    id: int
    email: str
    diet: Diet
    allergens: list[Allergen]
    city: City
    budget: int | None
    address: str
    lat: float
    lng: float

    @computed_field
    @property
    def area(self) -> str:
        """The preset delivery area, which sets the location used for delivery times."""
        areas = AREAS[self.city]
        return min(areas, key=lambda a: abs(a["lat"] - self.lat) + abs(a["lng"] - self.lng))["name"]
