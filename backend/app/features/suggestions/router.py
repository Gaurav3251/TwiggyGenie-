from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.features.auth.dependencies import current_user
from app.features.suggestions.service import Suggestions, suggest
from app.features.users.schemas import UserView

router = APIRouter(tags=["suggestions"])


@router.get("/suggestions")
def suggestions(user: UserView = Depends(current_user), db: Session = Depends(get_db)) -> Suggestions:
    return suggest(db, user)
