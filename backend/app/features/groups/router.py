from fastapi import APIRouter, Depends, Header, Request
from sqlalchemy.orm import Session

from app.core.client import client_ip
from app.core.config import get_settings
from app.core.database import get_db
from app.features.auth.dependencies import current_user
from app.features.groups import service
from app.features.groups.schemas import (
    AddedItem,
    AddGroupItem,
    CollectedCart,
    CollectGroup,
    GroupView,
    GuestGroupView,
    StartGroup,
)
from app.features.limits import service as limits
from app.features.users.schemas import UserView

router = APIRouter(prefix="/groups", tags=["groups"])


@router.post("", status_code=201)
def start(body: StartGroup, user: UserView = Depends(current_user), db: Session = Depends(get_db)) -> GroupView:
    return service.start(db, user, body.restaurant_id)


@router.get("/mine")
def mine(user: UserView = Depends(current_user), db: Session = Depends(get_db)) -> GroupView | None:
    return service.current(db, user)


@router.post("/{code}/close", status_code=204)
def close(code: str, user: UserView = Depends(current_user), db: Session = Depends(get_db)) -> None:
    service.close(db, user, code)


@router.post("/{code}/collect")
def collect(
    code: str, body: CollectGroup, user: UserView = Depends(current_user), db: Session = Depends(get_db)
) -> CollectedCart:
    return service.collect(db, user, code, body.replace_cart)


# The routes below are for friends: the unguessable code is the only credential.


@router.get("/{code}")
def guest_view(code: str, db: Session = Depends(get_db)) -> GuestGroupView:
    return service.guest_view(db, code)


@router.post("/{code}/items", status_code=201)
def add_item(code: str, body: AddGroupItem, request: Request, db: Session = Depends(get_db)) -> AddedItem:
    limit = get_settings().guest_items_per_ip_hour
    message = "Too many additions from your network. Try again later."
    limits.hit(db, f"guest:{client_ip(request)}", limit, limits.HOUR, message)
    return service.add_item(db, code, body)


@router.delete("/{code}/items/{item_id}", status_code=204)
def remove_item(code: str, item_id: int, x_item_key: str = Header(), db: Session = Depends(get_db)) -> None:
    service.remove_item(db, code, item_id, x_item_key)
