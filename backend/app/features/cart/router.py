from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.features.auth.dependencies import current_user
from app.features.cart import service
from app.features.cart.schemas import CartItemInput, CartView
from app.features.users.schemas import UserView

router = APIRouter(prefix="/cart", tags=["cart"])


@router.get("")
def view(user: UserView = Depends(current_user), db: Session = Depends(get_db)) -> CartView:
    return service.view_cart(db, user)


@router.post("/items")
def add(body: CartItemInput, user: UserView = Depends(current_user), db: Session = Depends(get_db)) -> CartView:
    return service.add_to_cart(db, user, body.dish_id, body.quantity, body.mode, body.replace_cart)
