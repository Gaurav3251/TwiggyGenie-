import uuid
from datetime import UTC, datetime, timedelta
from functools import lru_cache

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.core.security import hash_password, new_token, token_digest, verify_password
from app.features.auth.models import ApiToken
from app.features.users.models import User
from app.features.users.schemas import ProfileInput, UserView
from app.features.users.service import profile_columns, to_view


def issue_token(db: Session, user_id: int) -> str:
    token = new_token()
    expires_at = datetime.now(UTC) + timedelta(days=get_settings().token_days)
    db.add(ApiToken(token_hash=token_digest(token), user_id=user_id, expires_at=expires_at))
    db.commit()
    return token


def create_user(db: Session, email: str, password: str, profile: ProfileInput) -> UserView:
    user = User(email=email.lower(), password_hash=hash_password(password), **profile_columns(profile))
    db.add(user)
    try:
        db.commit()
    except IntegrityError as err:
        db.rollback()
        raise AppError("email_taken", "That email is already registered", 409) from err
    return to_view(user)


@lru_cache
def _dummy_hash() -> str:
    """Checked for unknown emails, so both kinds of failure take the same time."""
    return hash_password(uuid.uuid4().hex)


def revoke_tokens(db: Session, user_id: int, token: str | None = None) -> None:
    """Without a token, signs the user out everywhere."""
    statement = delete(ApiToken).where(ApiToken.user_id == user_id)
    if token:
        statement = statement.where(ApiToken.token_hash == token_digest(token))
    db.execute(statement)
    db.commit()


def login(db: Session, email: str, password: str) -> tuple[str, UserView]:
    user = db.scalar(select(User).where(User.email == email.lower()))
    matches = verify_password(password, user.password_hash if user else _dummy_hash())
    if not user or not matches:
        raise AppError("bad_credentials", "Wrong email or password", 401)
    return issue_token(db, user.id), to_view(user)


def user_for_token(db: Session, token: str) -> UserView | None:
    if not token:
        return None
    user = db.scalar(
        select(User)
        .join(ApiToken, ApiToken.user_id == User.id)
        .where(ApiToken.token_hash == token_digest(token), ApiToken.expires_at > datetime.now(UTC))
    )
    return to_view(user) if user else None


def create_eval_user(db: Session, profile: ProfileInput) -> str:
    """For POST /api/eval/token: a brand new user with the given profile."""
    user = create_user(db, f"eval-{uuid.uuid4()}@eval.example.com", uuid.uuid4().hex, profile)
    return issue_token(db, user.id)
