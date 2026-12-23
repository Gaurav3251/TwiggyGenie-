from fastapi import Depends, Header
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import bearer_token
from app.features.auth import service
from app.features.users.schemas import UserView


def current_user(authorization: str | None = Header(default=None), db: Session = Depends(get_db)) -> UserView:
    user = service.user_for_token(db, bearer_token(authorization))
    if not user:
        raise AppError("unauthorized", "Please log in", 401)
    return user
