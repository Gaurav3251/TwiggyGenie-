from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.features.auth.dependencies import current_user
from app.features.users import service
from app.features.users.areas import AREAS
from app.features.users.schemas import ProfileInput, UserView

router = APIRouter(tags=["users"])


@router.get("/areas")
def areas() -> dict:
    return AREAS


@router.get("/me")
def me(user: UserView = Depends(current_user)) -> UserView:
    return user


@router.put("/me")
def update_me(profile: ProfileInput, user: UserView = Depends(current_user), db: Session = Depends(get_db)) -> UserView:
    return service.update_profile(db, user.id, profile)
