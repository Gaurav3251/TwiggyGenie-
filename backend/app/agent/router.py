"""POST /api/chat streams the agent's steps as server-sent events."""

import json
import logging
import queue
import threading
from collections.abc import Iterator
from functools import lru_cache
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.agent.checkpoints import get_checkpointer
from app.agent.graph import build_graph
from app.agent.memory import remember
from app.agent.runner import run_turn
from app.agent.state import Turn
from app.agent.usage import count_message
from app.core.client import client_ip
from app.core.config import get_settings
from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import bearer_token
from app.features.auth.dependencies import current_user
from app.features.users.schemas import UserView
from app.integrations.llm.provider import default_model
from app.integrations.mcp_client.toolbox import connect

router = APIRouter(tags=["chat"])
log = logging.getLogger(__name__)


class ChatInput(BaseModel):
    message: str = Field(max_length=500)
    threadId: UUID  # noqa: N815 - wire name used by the web app

    @field_validator("message")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("message is empty")
        return value.strip()


@lru_cache
def _graph():
    return build_graph(default_model(), get_checkpointer())


def warm_up() -> None:
    """Loads the model libraries in the background when the server starts, so the first message does not wait."""
    threading.Thread(target=_graph, daemon=True).start()


@router.post("/chat")
def chat(
    body: ChatInput,
    request: Request,
    authorization: str | None = Header(default=None),
    user: UserView = Depends(current_user),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    count_message(db, user.id, client_ip(request))
    token = bearer_token(authorization)
    memory = remember(db, user)
    events: queue.Queue[dict | None] = queue.Queue()

    def work() -> None:
        try:
            with connect(get_settings().mcp_endpoint, token) as toolbox:
                # The user id is part of the thread id, so nobody can resume another user's conversation.
                run_turn(_graph(), f"{user.id}:{body.threadId}", body.message, Turn(toolbox, user, events.put, memory))
        except AppError as err:
            events.put({"type": "error", "message": err.message})
        except Exception:
            log.exception("chat failed")
            events.put({"type": "error", "message": "Something went wrong. Please try again."})
        finally:
            events.put({"type": "done"})
            events.put(None)

    def stream() -> Iterator[str]:
        threading.Thread(target=work, daemon=True).start()
        while (event := events.get()) is not None:
            yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"

    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})
