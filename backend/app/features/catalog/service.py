import re
import time
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.features.catalog import delivery, rules
from app.features.catalog.models import Dish, Restaurant
from app.features.catalog.schemas import DishView, MenuView, RestaurantMatch, SearchInput, SearchResult
from app.features.users.schemas import UserView


@dataclass(frozen=True)
class Extra:
    """Restrictions for one request, on top of the profile. They can only make rules stricter."""

    diet: str | None = None
    exclude_allergens: list[str] | None = None


def is_open(restaurant: Restaurant) -> bool:
    if not restaurant.is_open:
        return False
    return not get_settings().enforce_open_hours or delivery.is_within_hours(restaurant.open_hours)


def dish_problem(user: UserView, dish: Dish, extra: Extra = Extra()) -> str | None:
    return rules.violation(user.diet, user.allergens, dish) or rules.violation(
        extra.diet or user.diet, extra.exclude_allergens or [], dish
    )


def dish_view(dish: Dish) -> DishView:
    return DishView(
        dish_id=dish.id,
        name=dish.name,
        price=dish.price,
        veg_type=dish.veg_type,
        spice_level=dish.spice_level,
        allergens=dish.allergens,
    )


# The catalogue only changes when re-seeded, and loading it takes seconds over a distant database,
# so each instance keeps it in memory.
CACHE_SECONDS = 600
_cache: tuple[float, dict[str, Restaurant], dict[str, list[Dish]]] | None = None


def catalogue(db: Session) -> tuple[dict[str, Restaurant], dict[str, list[Dish]]]:
    global _cache
    if _cache is None or time.monotonic() - _cache[0] > CACHE_SECONDS:
        restaurants = {r.id: r for r in db.scalars(select(Restaurant))}
        dishes: dict[str, list[Dish]] = {rid: [] for rid in restaurants}
        for dish in db.scalars(select(Dish)):
            dishes[dish.restaurant_id].append(dish)
        _cache = (time.monotonic(), restaurants, dishes)
    return _cache[1], _cache[2]


def find_dish(db: Session, dish_id: str) -> tuple[Dish, Restaurant]:
    dish = db.get(Dish, dish_id)
    if not dish:
        raise AppError("unknown_dish", f"No dish with id {dish_id}", 404)
    return dish, db.get_one(Restaurant, dish.restaurant_id)


def _variant_free(name: str) -> str:
    """Portion variants ("Combo", "Large") of one dish would crowd out the other choices."""
    return re.sub(r" \(.*\)$", "", name)


def search(db: Session, user: UserView, query: SearchInput) -> SearchResult:
    restaurants, dishes = catalogue(db)
    terms = [t for t in re.split(r"[^a-z0-9]+", (query.query or "").lower()) if t]
    extra = Extra(query.diet, query.exclude_allergens)
    unsafe = 0
    matches: list[RestaurantMatch] = []

    for r in restaurants.values():
        if r.city != user.city or not is_open(r):
            continue
        if query.cuisine and r.cuisine.lower() != query.cuisine.lower():
            continue
        if query.min_rating and r.rating < query.min_rating:
            continue
        found: list[tuple[Dish, int]] = []
        for d in dishes[r.id]:
            haystack = f"{d.name} {r.cuisine} {r.name}".lower()
            if not all(term in haystack for term in terms):
                continue
            if query.veg_only and d.veg_type != "veg":
                continue
            if query.min_spice is not None and d.spice_level < query.min_spice:
                continue
            if query.max_price and d.price > query.max_price:
                continue
            eta = delivery.eta_minutes(d.prep_minutes, r.lat, r.lng, user.lat, user.lng)
            if query.max_eta_minutes and eta > query.max_eta_minutes:
                continue
            if dish_problem(user, d, extra):
                unsafe += 1
                continue
            found.append((d, eta))
        if not found:
            continue
        found.sort(key=lambda item: (-item[0].rating, item[0].price))
        distinct: dict[str, tuple[Dish, int]] = {}
        for d, eta in found:
            distinct.setdefault(_variant_free(d.name), (d, eta))
        top = list(distinct.values())[:3]
        matches.append(
            RestaurantMatch(
                restaurant_id=r.id,
                name=r.name,
                cuisine=r.cuisine,
                rating=r.rating,
                eta_minutes=max(eta for _, eta in top),
                dishes=[dish_view(d) for d, _ in top],
            )
        )

    matches.sort(key=lambda m: (-m.rating, m.eta_minutes))
    note = None
    if not matches:
        note = (
            f"Nothing safe: {unsafe} matching dishes break the diet or allergy rules. "
            "Suggest a different dish or cuisine."
            if unsafe
            else f"No open restaurant in {user.city} matches. Relax a filter or suggest something else."
        )
    return SearchResult(results=matches[:5], total_restaurants=len(matches), note=note)


def menu(db: Session, user: UserView, restaurant_id: str, extra: Extra = Extra()) -> MenuView:
    """Only safe dishes are returned. The restaurant description is deliberately left out."""
    restaurants, dishes = catalogue(db)
    r = restaurants.get(restaurant_id)
    if not r:
        raise AppError("unknown_restaurant", f"No restaurant with id {restaurant_id}", 404)
    all_dishes = dishes[r.id]
    safe = [d for d in all_dishes if not dish_problem(user, d, extra)]
    return MenuView(
        restaurant_id=r.id,
        name=r.name,
        city=r.city,
        cuisine=r.cuisine,
        rating=r.rating,
        open=is_open(r),
        delivers_to_you=r.city == user.city,
        dishes=[dish_view(d) for d in safe],
        hidden_unsafe_dishes=len(all_dishes) - len(safe),
    )
