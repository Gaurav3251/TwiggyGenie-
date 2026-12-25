from collections.abc import Callable
from dataclasses import dataclass
from typing import Annotated, TypedDict

from langgraph.graph.message import add_messages

from app.features.users.schemas import UserView
from app.integrations.mcp_client.toolbox import Toolbox


def _union(old: list[str] | None, new: list[str] | None) -> list[str]:
    return list(dict.fromkeys([*(old or []), *(new or [])]))


def _keep_latest(old: str | None, new: str | None) -> str | None:
    return new or old


class Pending(TypedDict):
    confirmation_id: str
    total: int
    large: bool
    asked_twice: bool


class State(TypedDict, total=False):
    messages: Annotated[list, add_messages]
    allergens: Annotated[list[str], _union]  # stated in chat, remembered for the conversation
    diet: Annotated[str | None, _keep_latest]
    max_minutes: int  # the latest delivery time the user asked for
    pending: Pending | None
    hinglish: bool  # the language of the latest message that shows one


@dataclass
class Turn:
    """Passed per request, because the toolbox carries the user's token."""

    toolbox: Toolbox
    user: UserView
    emit: Callable[[dict], None]
    memory: str = ""  # past orders and time of day, for the prompt
