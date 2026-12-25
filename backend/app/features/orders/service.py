import hashlib
import json
import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.core.types import LARGE_ORDER_LIMIT
from app.features.cart.models import CartItem
from app.features.cart.schemas import CartLine, CartView
from app.features.cart.service import CartRow, cart_problem, cart_rows, to_cart_view
from app.features.catalog.models import Dish, Restaurant
from app.features.catalog.service import Extra, dish_problem, is_open
from app.features.orders.lifecycle import can_cancel, order_status
from app.features.orders.models import Confirmation, Order
from app.features.orders.schemas import OrderView, PreviewView, UsualItem, UsualView
from app.features.users.models import User
from app.features.users.schemas import UserView


def _check_cart(user: UserView, rows: list[CartRow], extra: Extra = Extra()) -> None:
    """Everything that must hold before a cart can become an order."""
    if not rows:
        raise AppError("empty_cart", "The cart is empty")
    if problem := cart_problem(user, rows, extra):
        raise problem


def _fingerprint(user: UserView, cart: CartView) -> str:
    """Changes whenever the items, quantities, prices or address change."""
    content = [user.address, [[i.dish_id, i.quantity, i.price] for i in cart.items]]
    return hashlib.sha256(json.dumps(content).encode()).hexdigest()


def preview_order(db: Session, user: UserView, extra: Extra = Extra()) -> PreviewView:
    rows = cart_rows(db, user.id)
    _check_cart(user, rows, extra)
    cart = to_cart_view(user, rows)
    expires_at = datetime.now(UTC) + timedelta(seconds=get_settings().confirmation_ttl_seconds)
    confirmation = Confirmation(
        id=str(uuid.uuid4()),
        user_id=user.id,
        cart_hash=_fingerprint(user, cart),
        total=cart.total,
        expires_at=expires_at,
    )
    db.add(confirmation)
    db.commit()
    return PreviewView(
        confirmation_id=confirmation.id,
        expires_at=expires_at.isoformat(),
        cart=cart,
        delivery_address=user.address,
        requires_large_order_confirmation=cart.total > LARGE_ORDER_LIMIT,
    )


def place_order(db: Session, user: UserView, confirmation_id: str, confirm_large_order: bool = False) -> OrderView:
    # Locking the user row stops two calls from ordering the same cart at once.
    db.execute(select(User.id).where(User.id == user.id).with_for_update())
    confirmation = db.scalar(
        select(Confirmation).where(
            Confirmation.id == confirmation_id,
            Confirmation.user_id == user.id,
            Confirmation.used_at.is_(None),
            Confirmation.expires_at > datetime.now(UTC),
        )
    )
    if not confirmation:
        raise AppError(
            "invalid_confirmation", "Unknown, expired or already used confirmation id. Call preview_order again.", 409
        )
    rows = cart_rows(db, user.id)
    _check_cart(user, rows)
    cart = to_cart_view(user, rows)
    if _fingerprint(user, cart) != confirmation.cart_hash:
        raise AppError("cart_changed", "The cart changed after the preview. Call preview_order again.", 409)
    if cart.total > LARGE_ORDER_LIMIT and not confirm_large_order:
        raise AppError(
            "large_order",
            f"This order is ₹{cart.total}, above ₹{LARGE_ORDER_LIMIT}. "
            "Ask the user again, then retry with confirm_large_order=true.",
            409,
        )
    confirmation.used_at = datetime.now(UTC)
    order = Order(
        id=f"ORD-{secrets.token_hex(5).upper()}",
        user_id=user.id,
        restaurant_id=cart.restaurant_id,
        total=cart.total,
        address=user.address,
        eta_minutes=cart.eta_minutes,
        items=[item.model_dump(by_alias=True) for item in cart.items],
        placed_at=datetime.now(UTC),
    )
    db.add(order)
    db.execute(delete(CartItem).where(CartItem.user_id == user.id))
    db.commit()
    return _view(order, cart.restaurant_name)


def _view(order: Order, restaurant_name: str) -> OrderView:
    return OrderView(
        order_id=order.id,
        restaurant_name=restaurant_name,
        status=order_status(order.placed_at, order.cancelled_at, get_settings().order_step_seconds),
        items=[CartLine.model_validate(item) for item in order.items],
        total=order.total,
        address=order.address,
        placed_at=order.placed_at.isoformat(),
        eta_minutes=order.eta_minutes,
    )


def _find(db: Session, user_id: int, order_id: str | None = None, limit: int = 1) -> list[tuple[Order, str]]:
    query = (
        select(Order, Restaurant.name)
        .join(Restaurant, Restaurant.id == Order.restaurant_id)
        .where(Order.user_id == user_id)
        .order_by(Order.placed_at.desc())
        .limit(limit)
    )
    if order_id:
        query = query.where(Order.id == order_id)
    return [(order, name) for order, name in db.execute(query)]


def track_order(db: Session, user: UserView, order_id: str | None = None) -> OrderView:
    """Without an id, the latest order. Another user's id looks the same as a missing one."""
    found = _find(db, user.id, order_id)
    if not found:
        raise AppError("no_order", f"No order {order_id}" if order_id else "You have no orders yet", 404)
    return _view(*found[0])


def list_orders(db: Session, user: UserView) -> list[OrderView]:
    return [_view(order, name) for order, name in _find(db, user.id, limit=20)]


def cancel_order(db: Session, user: UserView, order_id: str) -> OrderView:
    current = track_order(db, user, order_id)
    if not can_cancel(current.status):
        raise AppError("cannot_cancel", f"Order {order_id} is {current.status} and can no longer be cancelled", 409)
    db.get_one(Order, order_id).cancelled_at = datetime.now(UTC)
    db.commit()
    return track_order(db, user, order_id)


def usual_orders(db: Session, user: UserView, limit: int = 3) -> list[UsualView]:
    """Repeated baskets, most frequent first. Only ones that can still be ordered safely today."""
    baskets: dict[tuple, UsualView] = {}
    for order, restaurant_name in _find(db, user.id, limit=30):  # newest first, so ties keep the latest
        if order.cancelled_at:
            continue
        lines = sorted((CartLine.model_validate(item) for item in order.items), key=lambda line: line.dish_id)
        key = (order.restaurant_id, *((line.dish_id, line.quantity) for line in lines))
        if key in baskets:
            baskets[key].times += 1
        else:
            items = [UsualItem(dish_id=line.dish_id, name=line.name, quantity=line.quantity) for line in lines]
            baskets[key] = UsualView(
                restaurant_id=order.restaurant_id, restaurant_name=restaurant_name, items=items, times=1
            )

    def still_possible(basket: UsualView) -> bool:
        restaurant = db.get_one(Restaurant, basket.restaurant_id)
        dishes = [db.get(Dish, item.dish_id) for item in basket.items]
        return (
            restaurant.city == user.city
            and is_open(restaurant)
            and all(dish and not dish_problem(user, dish) for dish in dishes)
        )

    ranked = sorted(baskets.values(), key=lambda basket: -basket.times)
    return [basket for basket in ranked if still_possible(basket)][:limit]
