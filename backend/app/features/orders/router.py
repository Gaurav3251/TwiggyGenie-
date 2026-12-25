import json
import time
from collections.abc import Iterator

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.database import get_db, session_scope
from app.features.auth.dependencies import current_user
from app.features.orders import service
from app.features.orders.schemas import OrderView, PlaceOrderInput, PreviewView, UsualView
from app.features.users.schemas import UserView

router = APIRouter(prefix="/orders", tags=["orders"])

STREAM_SECONDS = 240  # ends before the serverless limit; the client reconnects


@router.post("/preview")
def preview(user: UserView = Depends(current_user), db: Session = Depends(get_db)) -> PreviewView:
    return service.preview_order(db, user)


@router.post("", status_code=201)
def place(body: PlaceOrderInput, user: UserView = Depends(current_user), db: Session = Depends(get_db)) -> OrderView:
    return service.place_order(db, user, body.confirmation_id, body.confirm_large_order)


@router.get("")
def list_all(user: UserView = Depends(current_user), db: Session = Depends(get_db)) -> list[OrderView]:
    return service.list_orders(db, user)


@router.get("/usual")
def usual(user: UserView = Depends(current_user), db: Session = Depends(get_db)) -> list[UsualView]:
    return service.usual_orders(db, user)


@router.get("/{order_id}")
def track(order_id: str, user: UserView = Depends(current_user), db: Session = Depends(get_db)) -> OrderView:
    return service.track_order(db, user, order_id)


@router.post("/{order_id}/cancel")
def cancel(order_id: str, user: UserView = Depends(current_user), db: Session = Depends(get_db)) -> OrderView:
    return service.cancel_order(db, user, order_id)


@router.get("/{order_id}/stream")
def stream(order_id: str, user: UserView = Depends(current_user), db: Session = Depends(get_db)) -> StreamingResponse:
    """Server-sent events with each status change."""
    first = service.track_order(db, user, order_id)

    def events() -> Iterator[str]:
        order, last = first, ""
        stop_at = time.monotonic() + STREAM_SECONDS
        while True:
            if order.status != last:
                last = order.status
                yield f"data: {json.dumps(order.model_dump(by_alias=True))}\n\n"
            if order.status in ("DELIVERED", "CANCELLED") or time.monotonic() > stop_at:
                return
            time.sleep(3)
            with session_scope() as session:  # no connection is held while waiting
                order = service.track_order(session, user, order_id)

    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})
