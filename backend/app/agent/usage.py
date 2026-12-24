from datetime import UTC, datetime

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.agent.models import ChatUsage
from app.core.config import get_settings
from app.core.errors import AppError
from app.features.limits import service as limits


def count_message(db: Session, user_id: int, ip: str) -> None:
    """Protects the shared free LLM quota: per user, per network, then for everyone together."""
    settings = get_settings()
    limit = settings.daily_message_limit
    statement = insert(ChatUsage).values(user_id=user_id, day=datetime.now(UTC).date(), messages=1)
    statement = statement.on_conflict_do_update(
        index_elements=["user_id", "day"], set_={"messages": ChatUsage.messages + 1}
    ).returning(ChatUsage.messages)
    used = db.scalar(statement)
    db.commit()
    if used > limit:
        raise AppError("daily_limit", f"Daily limit of {limit} messages reached. Try again tomorrow.", 429)
    busy = "Genie has reached today's message limit. You can still order from the menu."
    limits.hit(db, f"chat:{ip}", settings.chat_messages_per_ip_day, limits.DAY, busy)
    limits.hit(db, "chat:everyone", settings.chat_messages_total_day, limits.DAY, busy)
