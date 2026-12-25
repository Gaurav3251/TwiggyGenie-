from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.features.cart.models import CartItem
from app.features.cart.schemas import CartLine, CartView
from app.features.catalog import delivery
from app.features.catalog.models import Dish, Restaurant
from app.features.catalog.service import Extra, dish_problem, find_dish, is_open
from app.features.users.models import User
from app.features.users.schemas import UserView

MAX_QUANTITY = 50
CartRow = tuple[int, Dish, Restaurant]


def cart_rows(db: Session, user_id: int) -> list[CartRow]:
    query = (
        select(CartItem.quantity, Dish, Restaurant)
        .join(Dish, Dish.id == CartItem.dish_id)
        .join(Restaurant, Restaurant.id == Dish.restaurant_id)
        .where(CartItem.user_id == user_id)
        .order_by(Dish.id)
    )
    return [(quantity, dish, restaurant) for quantity, dish, restaurant in db.execute(query)]


def cart_problem(user: UserView, rows: list[CartRow], extra: Extra = Extra()) -> AppError | None:
    """What stops this cart from being ordered. The profile or the restaurant may have changed since it was filled."""
    restaurant = rows[0][2]
    if any(r.id != restaurant.id for _, _, r in rows):
        return AppError("mixed_cart", "An order can only come from one restaurant", 409)
    if restaurant.city != user.city:
        return AppError(
            "wrong_city",
            f"{restaurant.name} delivers in {restaurant.city}, not {user.city}. "
            f"Clear the cart to order in {user.city}.",
        )
    if not is_open(restaurant):
        return AppError("restaurant_closed", f"{restaurant.name} is closed and cannot take orders", 409)
    for _, dish, _ in rows:
        if problem := dish_problem(user, dish, extra):
            return AppError("unsafe_dish", f"{problem}. Remove it from the cart first.", 422)
    return None


def to_cart_view(user: UserView, rows: list[CartRow]) -> CartView:
    items = [CartLine(dish_id=d.id, name=d.name, quantity=q, price=d.price, line_total=d.price * q) for q, d, _ in rows]
    total = sum(item.line_total for item in items)
    restaurant = rows[0][2] if rows else None
    eta = None
    if restaurant and restaurant.city == user.city:
        prep = max(d.prep_minutes for _, d, _ in rows)
        eta = delivery.eta_minutes(prep, restaurant.lat, restaurant.lng, user.lat, user.lng)
    warnings = []
    if user.budget and total > user.budget:
        warnings.append(f"Total ₹{total} is above your usual budget of ₹{user.budget}")
    problem = cart_problem(user, rows) if rows else None
    return CartView(
        restaurant_id=restaurant.id if restaurant else None,
        restaurant_name=restaurant.name if restaurant else None,
        items=items,
        total=total,
        eta_minutes=eta,
        warnings=warnings,
        problem=problem.message if problem else None,
    )


def view_cart(db: Session, user: UserView) -> CartView:
    return to_cart_view(user, cart_rows(db, user.id))


def add_to_cart(
    db: Session,
    user: UserView,
    dish_id: str,
    quantity: int,
    mode: str = "add",
    replace_cart: bool = False,
    extra: Extra = Extra(),
) -> CartView:
    """mode "add" increases the quantity, "set" replaces it. Setting 0 removes the dish."""
    # One change to a user's cart at a time, or two requests could mix restaurants or lose a quantity.
    db.execute(select(User.id).where(User.id == user.id).with_for_update())
    dish, restaurant = find_dish(db, dish_id)
    rows = cart_rows(db, user.id)
    current = next((q for q, d, _ in rows if d.id == dish.id), 0)
    total_quantity = quantity if mode == "set" else current + quantity

    if total_quantity <= 0:
        db.execute(delete(CartItem).where(CartItem.user_id == user.id, CartItem.dish_id == dish.id))
        db.commit()
        return view_cart(db, user)
    if total_quantity > MAX_QUANTITY:
        raise AppError("too_many", f"At most {MAX_QUANTITY} of one dish per order")
    if restaurant.city != user.city:
        raise AppError("wrong_city", f"{restaurant.name} does not deliver to {user.city}")
    if not is_open(restaurant):
        raise AppError("restaurant_closed", f"{restaurant.name} is closed and cannot take orders", 409)
    if problem := dish_problem(user, dish, extra):
        raise AppError("unsafe_dish", f"{problem}. It was not added.", 422)

    other = next((r for _, _, r in rows if r.id != restaurant.id), None)
    if other and not replace_cart:
        raise AppError(
            "different_restaurant",
            f"The cart has items from {other.name}. Ask the user, then retry with replace_cart=true to start over.",
            409,
        )
    if other:
        db.execute(delete(CartItem).where(CartItem.user_id == user.id))
    db.execute(
        insert(CartItem)
        .values(user_id=user.id, dish_id=dish.id, quantity=total_quantity)
        .on_conflict_do_update(index_elements=["user_id", "dish_id"], set_={"quantity": total_quantity})
    )
    db.commit()
    return view_cart(db, user)
