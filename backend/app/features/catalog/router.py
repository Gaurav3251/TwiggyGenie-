from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.features.auth.dependencies import current_user
from app.features.catalog import service
from app.features.catalog.schemas import BrowseInput, MenuView, SearchResult
from app.features.users.schemas import UserView

router = APIRouter(prefix="/restaurants", tags=["catalog"])


@router.get("")
def search(
    query: Annotated[BrowseInput, Query()],
    user: UserView = Depends(current_user),
    db: Session = Depends(get_db),
) -> SearchResult:
    return service.search(db, user, query, query.limit)


@router.get("/{restaurant_id}/menu")
def menu(restaurant_id: str, user: UserView = Depends(current_user), db: Session = Depends(get_db)) -> MenuView:
    return service.menu(db, user, restaurant_id)
