"""Ideas for the current meal and the live weather in the user's delivery area."""

from dataclasses import asdict
from datetime import UTC, datetime, timedelta

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.schemas import CamelModel
from app.features.catalog.schemas import RestaurantMatch, SearchInput
from app.features.catalog.service import search
from app.features.users.schemas import UserView
from app.integrations.weather.open_meteo import Sky, Weather, current_weather

# (first hour in India, meal, heading, cuisines that suit it)
MEALS = [
    (5, "breakfast", "Good morning. Start with something warm", ("South Indian", "Healthy", "Street Food")),
    (11, "lunch", "Lunch time", ("North Indian", "Biryani", "Healthy")),
    (16, "evening snack", "Snack o'clock", ("Street Food", "Chinese", "Desserts")),
    (19, "dinner", "Dinner plans", ("North Indian", "Chinese", "Biryani")),
    (23, "late-night bite", "Still up? A late bite", ("Desserts", "Street Food", "Biryani")),
]
HOT, COOL, CHILLY = 32, 22, 16  # what it feels like, in degrees Celsius
COUNT = 3


class SuggestedDish(CamelModel):
    dish_id: str
    name: str
    price: int
    veg_type: str
    spice_level: int
    cuisine: str
    restaurant_id: str
    restaurant_name: str
    eta_minutes: int


class WeatherNow(CamelModel):
    celsius: int
    feels_like: int
    sky: Sky
    label: str
    place: str


class Suggestions(CamelModel):
    meal: str
    headline: str
    weather: WeatherNow | None
    dishes: list[SuggestedDish]
    examples: list[str]  # requests that work for this user


def meal_now(now: datetime | None = None) -> tuple[str, str, tuple[str, ...]]:
    hour = ((now or datetime.now(UTC)).astimezone(UTC) + timedelta(hours=5, minutes=30)).hour
    # Before the first meal starts it is still last night.
    _, meal, headline, cuisines = next((m for m in reversed(MEALS) if hour >= m[0]), MEALS[-1])
    return meal, headline, cuisines


def area_weather(user: UserView) -> Weather | None:
    return current_weather(user.lat, user.lng) if get_settings().use_weather else None


def weather_idea(weather: Weather | None, area: str) -> tuple[str, tuple[str, ...]] | None:
    """A heading and cuisines, only for weather that changes what people feel like eating."""
    if weather is None:
        return None
    if weather.wet:
        return f"{weather.label.capitalize()} in {area}. Something hot and crisp", ("Street Food", "Chinese")
    if weather.feels_like >= HOT:
        return f"A hot day in {area}. Something light", ("Healthy", "Desserts")
    if weather.feels_like <= COOL:
        word = "chilly" if weather.feels_like <= CHILLY else "cool"
        return f"It's {word} in {area}. Something warming", ("North Indian", "Biryani")
    return None


def suggest(db: Session, user: UserView, now: datetime | None = None) -> Suggestions:
    meal, headline, cuisines = meal_now(now)
    weather = area_weather(user)
    if idea := weather_idea(weather, user.area):
        headline = idea[0]
        cuisines = tuple(dict.fromkeys([*idea[1], *cuisines]))[:COUNT]
    anything = search(db, user, SearchInput(max_price=user.budget)).results
    places = {}
    for cuisine in cuisines:
        for place in search(db, user, SearchInput(cuisine=cuisine, max_price=user.budget)).results[:1]:
            places[place.restaurant_id] = place
    for place in anything:  # few places are open late or early, so any cuisine fills the gaps
        places.setdefault(place.restaurant_id, place)
    dishes = [_card(p) for p in list(places.values())[:COUNT]]
    return Suggestions(
        meal=meal,
        headline=headline,
        weather=weather and WeatherNow(**asdict(weather), place=f"{user.area}, {user.city}"),
        dishes=dishes,
        examples=_examples(db, user, {_plain(d.name) for d in dishes}),
    )


def _plain(name: str) -> str:
    """The dish without its size, so 'Dal (Large)' is 'Dal'."""
    return name.split(" (")[0]


def _examples(db: Session, user: UserView, shown: set[str]) -> list[str]:
    """Things to ask for, checked against what this user can eat and order right now."""

    def found(**limits) -> list[RestaurantMatch]:
        return search(db, user, SearchInput(**limits)).results

    examples = []
    if found(min_spice=3, max_price=300, max_eta_minutes=45):
        examples.append("Something spicy under ₹300, within 45 minutes")
    mains = [
        _plain(d.name)
        for c in ("Biryani", "North Indian", "South Indian")
        for p in found(cuisine=c)[:1]
        for d in p.dishes
    ]
    if main := next((name for name in mains if name not in shown), None):
        examples.append(f"{main} for two")
    if found(cuisine="Desserts"):
        examples.append("Mujhe kuch meetha chahiye")
    return examples


def _card(place: RestaurantMatch) -> SuggestedDish:
    dish = place.dishes[0]
    return SuggestedDish(
        dish_id=dish.dish_id,
        name=dish.name,
        price=dish.price,
        veg_type=dish.veg_type,
        spice_level=dish.spice_level,
        cuisine=place.cuisine,
        restaurant_id=place.restaurant_id,
        restaurant_name=place.name,
        eta_minutes=place.eta_minutes,
    )
