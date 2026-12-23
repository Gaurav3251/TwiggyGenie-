from datetime import UTC, datetime

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.agent.models import ChatUsage
from app.core.config import get_settings
from app.core.errors import AppError


def count_message(db: Session, user_id: int) -> None:
    """Protects the shared free LLM quota from one user."""
    limit = get_settings().daily_message_limit
    statement = insert(ChatUsage).values(user_id=user_id, day=datetime.now(UTC).date(), messages=1)
    statement = statement.on_conflict_do_update(
        index_elements=["user_id", "day"], set_={"messages": ChatUsage.messages + 1}
    ).returning(ChatUsage.messages)
    used = db.scalar(statement)
    db.commit()
    if used > limit:
        raise AppError("daily_limit", f"Daily limit of {limit} messages reached. Try again tomorrow.", 429)
