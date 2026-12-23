"""Conversation state is kept in Postgres, so it survives between serverless requests."""

from functools import lru_cache

from langgraph.checkpoint.postgres import PostgresSaver
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from app.core.config import get_settings


@lru_cache
def get_checkpointer() -> PostgresSaver:
    url = get_settings().require_database_url().replace("postgresql+psycopg://", "postgresql://")
    pool = ConnectionPool(
        url,
        min_size=0,
        max_size=5,
        open=True,
        kwargs={"autocommit": True, "prepare_threshold": None, "row_factory": dict_row},
    )
    return PostgresSaver(pool)
