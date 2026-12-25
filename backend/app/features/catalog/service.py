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
from app.features.catalog.words import understand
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


@dataclass
class _Hit:
    dish: Dish
    eta: int
    terms: set[str]  # the search words this dish matches
    in_name: int  # how many are in its own name, not only in the restaurant's


def _dishes(
    user: UserView, r: Restaurant, dishes: list[Dish], terms: list[str], query: SearchInput
) -> tuple[list[_Hit], int]:
    """Matching dishes that are safe for the user, and how many matches were not."""
    if query.cuisine and query.cuisine.lower() not in r.cuisine.lower():  # "Indian" means North and South Indian
        return [], 0
    if query.min_rating and r.rating < query.min_rating:
        return [], 0
    extra = Extra(query.diet, query.exclude_allergens)
    unsafe = 0
    hits: list[_Hit] = []
    for d in dishes:
        haystack = f"{d.name} {r.cuisine} {r.name}".lower()
        matched = {term for term in terms if term in haystack}
        if terms and not matched:
            continue
        if query.veg_only and d.veg_type != "veg":
            continue
        if query.min_spice is not None and d.spice_level < query.min_spice:
            continue
        if query.max_spice is not None and d.spice_level > query.max_spice:
            continue
        if query.max_price and d.price > query.max_price:
            continue
        eta = delivery.eta_minutes(d.prep_minutes, r.lat, r.lng, user.lat, user.lng)
        if query.max_eta_minutes and eta > query.max_eta_minutes:
            continue
        if dish_problem(user, d, extra):
            unsafe += len(matched) == len(terms)
            continue
        hits.append(_Hit(d, eta, matched, sum(term in d.name.lower() for term in terms)))
    return hits, unsafe


def _best(hits: list[_Hit], terms: list[str]) -> list[_Hit]:
    """Up to three dishes. Several words can also name several dishes, such as "paneer dal": then one of each."""
    whole = [h for h in hits if len(h.terms) == len(terms)]
    if not whole and set().union(*(h.terms for h in hits)) != set(terms):
        return []
    ranked = sorted(whole or hits, key=lambda h: (-h.in_name, -h.dish.rating, h.dish.price))
    distinct: dict[str, _Hit] = {}
    for hit in ranked:
        distinct.setdefault(_variant_free(hit.dish.name), hit)
    missing = set(terms)
    first, rest = [], []
    for hit in distinct.values():
        (first if missing & hit.terms else rest).append(hit)
        missing -= hit.terms
    return [*first, *rest][:3]


def _find(db: Session, user: UserView, terms: list[str], query: SearchInput) -> tuple[list[RestaurantMatch], int]:
    restaurants, dishes = catalogue(db)
    found: list[tuple[int, RestaurantMatch]] = []
    total_unsafe = 0
    for r in restaurants.values():
        if r.city != user.city or not is_open(r):
            continue
        hits, unsafe = _dishes(user, r, dishes[r.id], terms, query)
        total_unsafe += unsafe
        if top := _best(hits, terms):
            match = RestaurantMatch(
                restaurant_id=r.id,
                name=r.name,
                cuisine=r.cuisine,
                rating=r.rating,
                eta_minutes=max(h.eta for h in top),
                dishes=[dish_view(h.dish) for h in top],
            )
            found.append((max(h.in_name for h in top), match))
    found.sort(key=lambda f: (-f[0], -f[1].rating, f[1].eta_minutes))
    return [match for _, match in found], total_unsafe


# Limits that can be relaxed, never diet or allergies. (field, how to describe it, what makes a match closest)
_LIMITS = [
    ("max_eta_minutes", "within {:g} minutes", lambda m: m.eta_minutes),
    ("max_price", "under ₹{:g}", lambda m: min(d.price for d in m.dishes)),
    ("min_spice", "with spice level {} or more", lambda m: -max(d.spice_level for d in m.dishes)),
    ("max_spice", "with spice level {} or less", lambda m: min(d.spice_level for d in m.dishes)),
    ("min_rating", "rated {:g} or more", lambda m: -m.rating),
]


def _why_nothing(db: Session, user: UserView, terms: list[str], query: SearchInput, unsafe: int) -> str:
    """Names the limit that got in the way and the closest match without it, so nobody has to guess."""
    if unsafe:
        return (
            f"Nothing safe: {unsafe} matching dishes break the diet or allergy rules. "
            "Suggest a different dish or cuisine."
        )
    for field, words, distance in _LIMITS:
        limit = getattr(query, field)
        if limit is None:
            continue
        matches, _ = _find(db, user, terms, query.model_copy(update={field: None}))
        if matches:
            best = min(matches, key=distance)
            dish = min(best.dishes, key=lambda d: distance(best.model_copy(update={"dishes": [d]})))
            return (
                f"Nothing {words.format(limit)}. Closest without that limit: {dish.name} ({dish.dish_id}), "
                f"₹{dish.price}, spice level {dish.spice_level}, about {best.eta_minutes} minutes from {best.name}. "
                "Tell the user which limit it misses."
            )
    if len(terms) > 1:
        sold = [term for term in terms if _find(db, user, [term], query)[0]]
        if sold:
            missing = [term for term in terms if term not in sold]
            why = f"Not sold: {', '.join(missing)}." if missing else "They are sold by different restaurants."
            return f"No open restaurant in {user.city} matches all the words. Sold: {', '.join(sold)}. {why}"
    if query.cuisine and terms and _find(db, user, terms, query.model_copy(update={"cuisine": None}))[0]:
        return f"Nothing in {query.cuisine} cuisine. Search once more without cuisine: that finds close matches."
    others, _ = _find(db, user, [], query.model_copy(update={"cuisine": None}))
    names = list(dict.fromkeys(f"{m.dishes[0].name} ({m.dishes[0].dish_id})" for m in others))[:4]
    if not names:
        return f"No open restaurant in {user.city} has this. Suggest something else."
    return (
        f"No open restaurant in {user.city} has this. Safe dishes that are available: {', '.join(names)}. "
        "If the user named a dish, ask before choosing another. Otherwise search without query to see more."
    )


def search(db: Session, user: UserView, query: SearchInput, limit: int = 5) -> SearchResult:
    terms, query = understand(query)
    matches, unsafe = _find(db, user, terms, query)
    note = None if matches else _why_nothing(db, user, terms, query, unsafe)
    return SearchResult(results=matches[:limit], total_restaurants=len(matches), note=note)


def _on_menu(dish: Dish, terms: list[str], tastes: SearchInput) -> bool:
    if terms and not any(term in dish.name.lower() for term in terms):
        return False
    if tastes.veg_only and dish.veg_type != "veg":
        return False
    return (tastes.min_spice or 0) <= dish.spice_level <= (5 if tastes.max_spice is None else tastes.max_spice)


def menu(db: Session, user: UserView, restaurant_id: str, extra: Extra = Extra(), query: str | None = None) -> MenuView:
    """Only safe dishes are returned. The restaurant description is deliberately left out."""
    restaurants, dishes = catalogue(db)
    r = restaurants.get(restaurant_id)
    if not r:
        raise AppError("unknown_restaurant", f"No restaurant with id {restaurant_id}", 404)
    terms, tastes = understand(SearchInput(query=(query or "")[:80]))
    asked = [d for d in dishes[r.id] if _on_menu(d, terms, tastes)]
    safe = [d for d in asked if not dish_problem(user, d, extra)]
    return MenuView(
        restaurant_id=r.id,
        name=r.name,
        city=r.city,
        cuisine=r.cuisine,
        rating=r.rating,
        open=is_open(r),
        delivers_to_you=r.city == user.city,
        dishes=[dish_view(d) for d in safe],
        hidden_unsafe_dishes=len(asked) - len(safe),
        note="Nothing safe here matches that. Omit query for the full menu." if query and not safe else None,
    )
