import logging

from fastapi import APIRouter, BackgroundTasks, Depends, Header, Request
from sqlalchemy.orm import Session

from app.core.client import client_ip
from app.core.config import get_settings
from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import bearer_token
from app.features.auth import service
from app.features.auth.dependencies import current_user
from app.features.auth.schemas import Credentials, ForgotInput, LogoutInput, ResetInput, SessionView, Signup, TokenView
from app.features.limits import service as limits
from app.features.users.schemas import ProfileInput, UserView
from app.integrations.email import smtp

router = APIRouter(tags=["auth"])
log = logging.getLogger(__name__)


def _count_new_account(db: Session, request: Request, kind: str, limit: int) -> None:
    limits.hit(
        db,
        f"{kind}:{client_ip(request)}",
        limit,
        limits.HOUR,
        "Too many new accounts from your network. Try again later.",
    )


@router.post("/auth/signup", status_code=201)
def signup(body: Signup, request: Request, db: Session = Depends(get_db)) -> SessionView:
    _count_new_account(db, request, "account", get_settings().accounts_per_ip_hour)
    user = service.create_user(db, body.email, body.password, body.profile)
    return SessionView(token=service.issue_token(db, user.id), user=user)


@router.post("/auth/login")
def login(body: Credentials, request: Request, db: Session = Depends(get_db)) -> SessionView:
    settings, ip = get_settings(), client_ip(request)
    wait = "Too many login attempts. Try again in a few minutes."
    # Keyed by address as well as account, so a stranger cannot lock somebody else out.
    account = f"login:{ip}:{body.email.lower()}"
    limits.hit(db, f"login:{ip}", settings.login_attempts_per_ip, limits.QUARTER_HOUR, wait)
    limits.hit(db, account, settings.login_attempts_per_account, limits.QUARTER_HOUR, wait)
    token, user = service.login(db, body.email, body.password)
    limits.reset(db, account)
    return SessionView(token=token, user=user)


@router.post("/auth/logout", status_code=204)
def logout(
    body: LogoutInput,
    authorization: str | None = Header(default=None),
    user: UserView = Depends(current_user),
    db: Session = Depends(get_db),
) -> None:
    """Revokes this token, or every token of the user."""
    service.revoke_tokens(db, user.id, None if body.everywhere else bearer_token(authorization))


def _send_reset_email(address: str, link: str) -> None:
    try:
        smtp.send(
            address,
            "Reset your Twiggy password",
            f"Open this link within 30 minutes to choose a new password:\n\n{link}\n\n"
            "If you did not ask for this, ignore this email. Your password has not changed.",
        )
    except Exception:
        log.exception("reset email failed")


@router.post("/auth/forgot", status_code=202)
def forgot(body: ForgotInput, request: Request, tasks: BackgroundTasks, db: Session = Depends(get_db)) -> dict:
    """Answers the same way whether or not the account exists."""
    if not smtp.is_configured():
        raise AppError("email_not_set_up", "Password reset emails are not set up on this site yet.", 503)
    wait = "Too many reset requests. Try again later."
    limits.hit(db, f"reset:{client_ip(request)}", get_settings().reset_emails_per_ip_hour, limits.HOUR, wait)
    limits.hit(db, f"reset:{body.email.lower()}", 3, limits.HOUR, wait)
    if found := service.request_password_reset(db, body.email):
        tasks.add_task(_send_reset_email, *found)  # afterwards, so the reply takes the same time for everyone
    return {"message": "If that email has an account, a reset link is on its way."}


@router.post("/auth/reset", status_code=204)
def reset(body: ResetInput, db: Session = Depends(get_db)) -> None:
    service.reset_password(db, body.token, body.password)


@router.post("/eval/token")
def eval_token(profile: ProfileInput, request: Request, db: Session = Depends(get_db)) -> TokenView:
    """Required by the hackathon tests."""
    _count_new_account(db, request, "eval", get_settings().eval_accounts_per_ip_hour)
    return TokenView(token=service.create_eval_user(db, profile))
