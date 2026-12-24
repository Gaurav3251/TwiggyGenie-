import time

from sqlalchemy import delete
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.features.limits.models import RateCounter

QUARTER_HOUR = 900
HOUR = 3600
DAY = 86_400


def hit(db: Session, key: str, limit: int, seconds: int, message: str) -> None:
    """Counts one attempt and refuses it once the window is full."""
    window = int(time.time() // seconds)
    statement = insert(RateCounter).values(key=key, window=window, hits=1)
    statement = statement.on_conflict_do_update(
        index_elements=["key", "window"], set_={"hits": RateCounter.hits + 1}
    ).returning(RateCounter.hits)
    used = db.scalar(statement)
    db.commit()
    if used > limit:
        raise AppError("rate_limited", message, 429)


def reset(db: Session, key: str) -> None:
    db.execute(delete(RateCounter).where(RateCounter.key == key))
    db.commit()
