"""Model routing over free tiers.

Every model has its own free quota. Calls go to the first model in LLM_MODELS that has quota left. A model
that runs out rests until its quota returns, so later messages do not wait for it to fail again. A turn that
is taking many steps moves to LLM_STRONG_MODEL. Simple replies (yes, no, track) never reach a model at all.
"""

import logging
import re
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, message_chunk_to_message

from app.core.config import get_settings
from app.core.errors import AppError

log = logging.getLogger(__name__)

# (messages, tool specs, called with each piece of text) -> full reply. Tests pass a scripted function instead.
Model = Callable[[list[BaseMessage], list[dict], Callable[[str], None]], AIMessage]

HARD_TURN_STEPS = 3  # model calls in one turn before the stronger model takes over
LONGEST_WAIT = 20  # seconds a user waits for quota to return when every model is resting
QUOTA_REST = 60
ERROR_REST = 60
MODEL_TIMEOUT = 12  # seconds; a stuck model must not hold up the reply, the next one takes over


@dataclass
class Route:
    name: str
    model: Any  # a LangChain chat model
    ready_at: float = 0


def _create(name: str) -> Any | None:
    """`gemini:model` or `groq:model`. None when that provider has no key."""
    settings = get_settings()
    provider, _, model = name.partition(":")
    if provider == "gemini" and settings.gemini_api_key:
        from langchain_google_genai import ChatGoogleGenerativeAI

        return ChatGoogleGenerativeAI(
            model=model, google_api_key=settings.gemini_api_key, max_retries=1, timeout=MODEL_TIMEOUT
        )
    if provider == "groq" and settings.groq_api_key:
        from langchain_groq import ChatGroq

        return ChatGroq(model=model, api_key=settings.groq_api_key, temperature=0, max_retries=0, timeout=MODEL_TIMEOUT)
    if provider not in ("gemini", "groq"):
        raise ValueError(f"Unknown provider in model name: {name}")
    return None


def _routes() -> list[Route]:
    names = [name.strip() for name in get_settings().llm_models.split(",") if name.strip()]
    return [Route(name, model) for name in names if (model := _create(name))]


def rest_seconds(error: str) -> float:
    """How long to leave a model alone after this error. Providers usually say when to come back."""
    if not re.search(r"\b429\b|RESOURCE_EXHAUSTED|rate.?limit", error, re.I):
        return ERROR_REST
    if re.search(r"per ?day|\bTPD\b|\bRPD\b", error, re.I):
        return 3600
    if match := re.search(r"(?:retry|try again) in (?:(\d+)m)?([\d.]+)s", error, re.I):
        return int(match[1] or 0) * 60 + float(match[2]) + 1
    return QUOTA_REST


def _is_hard(messages: list[BaseMessage]) -> bool:
    steps = 0
    for message in reversed(messages):
        if isinstance(message, HumanMessage):
            break
        steps += isinstance(message, AIMessage)
    return steps >= HARD_TURN_STEPS


def _stream(model: Any, messages: list[BaseMessage], on_text: Callable[[str], None]) -> AIMessage:
    whole = None
    for chunk in model.stream(messages):
        whole = chunk if whole is None else whole + chunk
        if text := str(chunk.text):
            on_text(text)
    if whole is None:
        raise RuntimeError("the model returned nothing")
    return message_chunk_to_message(whole)


def route_model(routes: list[Route], strong: str = "", sleep: Callable[[float], None] = time.sleep) -> Model:
    def call(messages: list[BaseMessage], tools: list[dict], on_text: Callable[[str], None]) -> AIMessage:
        if not routes:
            raise AppError("no_llm", "No LLM key is configured. Set GEMINI_API_KEY.", 503)
        specs = [{"type": "function", "function": tool} for tool in tools]
        order = sorted(routes, key=lambda r: r.name != strong) if _is_hard(messages) else routes
        streamed = False

        def show(text: str) -> None:
            nonlocal streamed
            streamed = True
            on_text(text)

        for last_round in (False, True):
            for route in order:
                if route.ready_at > time.monotonic():
                    continue
                try:
                    # After a failure mid-reply the next model's text is not streamed, so the two never mix.
                    # The full reply replaces the draft at the end.
                    return _stream(
                        route.model.bind_tools(specs) if specs else route.model,
                        messages,
                        (lambda _: None) if streamed else show,
                    )
                except Exception as err:  # noqa: BLE001 - any provider failure moves on to the next model
                    rest = rest_seconds(str(err))
                    route.ready_at = time.monotonic() + rest
                    log.warning("%s failed, resting it for %.0f s: %s", route.name, rest, str(err)[:300])
            wait = min(route.ready_at for route in routes) - time.monotonic()
            if last_round or wait > LONGEST_WAIT:
                break
            sleep(max(wait, 0))
        raise AppError("llm_unavailable", "The assistant is busy right now. Please try again in a minute.", 503)

    return call


def default_model() -> Model:
    return route_model(_routes(), get_settings().llm_strong_model)
