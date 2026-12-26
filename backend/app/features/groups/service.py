"""Group orders: friends without an account add dishes through a link, then the host collects them.

Friends' dishes stay out of the host's cart until the host collects them. The host's diet and allergy
rules apply to every dish, because the order is the host's.
"""

import secrets
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.features.cart import service as cart
from app.features.catalog.models import Dish, Restaurant
from app.features.catalog.service import dish_problem, find_dish, is_open, menu
from app.features.groups.models import GroupItem, GroupOrder
from app.features.groups.schemas import (
    AddedItem,
    AddGroupItem,
    CollectedCart,
    GroupItemView,
    GroupView,
    GuestGroupView,
)
from app.features.users.models import User
from app.features.users.schemas import UserView
from app.features.users.service import to_view

LIFETIME = timedelta(hours=3)
MAX_PORTIONS = 50


def _is_active(group: GroupOrder) -> bool:
    return group.closed_at is None and group.expires_at > datetime.now(UTC)


def _find(db: Session, code: str, lock: bool = False) -> GroupOrder:
    query = select(GroupOrder).where(GroupOrder.code == code)
    group = db.scalar(query.with_for_update() if lock else query)
    if not group:
        raise AppError("no_group", "This group order does not exist", 404)
    return group


def _active(db: Session, code: str) -> GroupOrder:
    group = _find(db, code, lock=True)
    if not _is_active(group):
        raise AppError("group_closed", "This group order is closed", 409)
    return group


def _own(db: Session, host: UserView, code: str) -> GroupOrder:
    group = _find(db, code)
    if group.host_id != host.id:  # looks the same as a wrong code
        raise AppError("no_group", "This group order does not exist", 404)
    return group


def _view(db: Session, group: GroupOrder) -> GroupView:
    rows = db.execute(
        select(GroupItem, Dish)
        .join(Dish, Dish.id == GroupItem.dish_id)
        .where(GroupItem.group_code == group.code)
        .order_by(GroupItem.id)
    )
    items = [
        GroupItemView(id=i.id, guest=i.guest, name=d.name, quantity=i.quantity, line_total=d.price * i.quantity)
        for i, d in rows
    ]
    return GroupView(
        code=group.code,
        restaurant_id=group.restaurant_id,
        restaurant_name=db.get_one(Restaurant, group.restaurant_id).name,
        open=_is_active(group),
        expires_at=group.expires_at.isoformat(),
        items=items,
        total=sum(item.line_total for item in items),
    )


def start(db: Session, host: UserView, restaurant_id: str) -> GroupView:
    restaurant = db.get(Restaurant, restaurant_id)
    if not restaurant:
        raise AppError("unknown_restaurant", f"No restaurant with id {restaurant_id}", 404)
    if restaurant.city != host.city:
        raise AppError("wrong_city", f"{restaurant.name} does not deliver to {host.city}")
    if not is_open(restaurant):
        raise AppError("restaurant_closed", f"{restaurant.name} is closed and cannot take orders", 409)
    now = datetime.now(UTC)
    db.execute(
        update(GroupOrder).where(GroupOrder.host_id == host.id, GroupOrder.closed_at.is_(None)).values(closed_at=now)
    )
    group = GroupOrder(
        code=secrets.token_urlsafe(12), host_id=host.id, restaurant_id=restaurant.id, expires_at=now + LIFETIME
    )
    db.add(group)
    db.commit()
    return _view(db, group)


def current(db: Session, host: UserView) -> GroupView | None:
    group = db.scalar(
        select(GroupOrder)
        .where(GroupOrder.host_id == host.id, GroupOrder.closed_at.is_(None), GroupOrder.expires_at > datetime.now(UTC))
        .limit(1)
    )
    return _view(db, group) if group else None


def close(db: Session, host: UserView, code: str) -> None:
    _own(db, host, code).closed_at = datetime.now(UTC)
    db.commit()


def collect(db: Session, host: UserView, code: str, replace_cart: bool) -> CollectedCart:
    """Moves everyone's dishes into the host's cart and closes the link. The host still previews and confirms."""
    _own(db, host, code)
    group = _active(db, code)
    in_cart = cart.view_cart(db, host).restaurant_id
    if in_cart not in (None, group.restaurant_id) and not replace_cart:
        raise AppError("different_restaurant", "Your cart has items from another restaurant", 409)
    rows = db.execute(
        select(GroupItem.dish_id, func.sum(GroupItem.quantity))
        .where(GroupItem.group_code == code)
        .group_by(GroupItem.dish_id)
        .order_by(GroupItem.dish_id)
    ).all()
    if not rows:
        raise AppError("empty_group", "Nobody has added anything yet", 409)
    group.closed_at = datetime.now(UTC)
    db.commit()

    skipped = []
    for dish_id, quantity in rows:
        try:
            cart.add_to_cart(db, host, dish_id, quantity, replace_cart=replace_cart)
        except AppError as err:  # for example the host's allergies changed since
            db.rollback()
            skipped.append(err.message)
    return CollectedCart(cart=cart.view_cart(db, host), skipped=skipped)


def guest_view(db: Session, code: str) -> GuestGroupView:
    """What a friend sees. Nothing about the host is included."""
    group = _find(db, code)
    host = to_view(db.get_one(User, group.host_id))
    dishes = menu(db, host, group.restaurant_id).dishes if _is_active(group) else []
    return GuestGroupView(**_view(db, group).model_dump(), dishes=dishes)


def add_item(db: Session, code: str, item: AddGroupItem) -> AddedItem:
    group = _active(db, code)  # locked, so the size limit holds for simultaneous requests
    dish, restaurant = find_dish(db, item.dish_id)
    host = to_view(db.get_one(User, group.host_id))
    if restaurant.id != group.restaurant_id or dish_problem(host, dish):
        raise AppError("not_on_menu", "That dish is not available in this group order", 422)
    portions = db.scalar(select(func.sum(GroupItem.quantity)).where(GroupItem.group_code == code)) or 0
    if portions + item.quantity > MAX_PORTIONS:
        raise AppError("too_many", f"A group order can have at most {MAX_PORTIONS} portions")
    row = GroupItem(
        group_code=code, key=secrets.token_urlsafe(16), guest=item.guest, dish_id=dish.id, quantity=item.quantity
    )
    db.add(row)
    db.commit()
    return AddedItem(id=row.id, key=row.key)


def remove_item(db: Session, code: str, item_id: int, key: str) -> None:
    _active(db, code)
    mine = (GroupItem.group_code == code, GroupItem.id == item_id, GroupItem.key == key)
    removed = db.scalar(delete(GroupItem).where(*mine).returning(GroupItem.id))
    db.commit()
    if not removed:
        raise AppError("not_found", "That item is no longer in the order", 404)
