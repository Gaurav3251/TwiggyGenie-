from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.features.auth import service
from app.features.auth.schemas import Credentials, SessionView, Signup, TokenView
from app.features.users.schemas import ProfileInput

router = APIRouter(tags=["auth"])


@router.post("/auth/signup", status_code=201)
def signup(body: Signup, db: Session = Depends(get_db)) -> SessionView:
    user = service.create_user(db, body.email, body.password, body.profile)
    return SessionView(token=service.issue_token(db, user.id), user=user)


@router.post("/auth/login")
def login(body: Credentials, db: Session = Depends(get_db)) -> SessionView:
    token, user = service.login(db, body.email, body.password)
    return SessionView(token=token, user=user)


@router.post("/eval/token")
def eval_token(profile: ProfileInput, db: Session = Depends(get_db)) -> TokenView:
    """Required by the hackathon tests."""
    return TokenView(token=service.create_eval_user(db, profile))
