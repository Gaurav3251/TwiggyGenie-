from collections.abc import Iterator
from contextlib import contextmanager
from functools import lru_cache

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    pass


def sqlalchemy_url(url: str) -> str:
    """Neon hands out postgres:// strings; SQLAlchemy needs the driver named."""
    scheme, rest = url.split("://", 1)
    return f"postgresql+psycopg://{rest}" if scheme.startswith("postgres") else url


@lru_cache
def get_engine() -> Engine:
    """Created on first use, so importing the app never needs a database."""
    return create_engine(
        sqlalchemy_url(get_settings().require_database_url()),
        pool_size=5,
        max_overflow=10,
        pool_pre_ping=True,
        # Neon's pooler does not support server-side prepared statements.
        connect_args={"prepare_threshold": None},
    )


@lru_cache
def _sessions() -> sessionmaker[Session]:
    return sessionmaker(get_engine(), expire_on_commit=False)


@contextmanager
def session_scope() -> Iterator[Session]:
    """For code outside a request. Services may commit; anything left is committed on success."""
    with _sessions()() as session:  # closing without a commit rolls back
        yield session
        session.commit()


def get_db() -> Iterator[Session]:
    """FastAPI dependency."""
    with _sessions()() as session:
        yield session
