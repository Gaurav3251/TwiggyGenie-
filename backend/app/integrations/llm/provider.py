"""LLM providers. Gemini first; Groq takes over when Gemini fails or runs out of free quota."""

import logging
from collections.abc import Callable

from langchain_core.messages import AIMessage, BaseMessage

from app.core.config import get_settings
from app.core.errors import AppError

log = logging.getLogger(__name__)

# (messages, tool specs) -> reply. Tests pass a scripted function instead.
Model = Callable[[list[BaseMessage], list[dict]], AIMessage]


def _providers() -> list:
    settings = get_settings()
    providers = []
    if settings.gemini_api_key:
        from langchain_google_genai import ChatGoogleGenerativeAI

        providers.append(
            ChatGoogleGenerativeAI(
                model=settings.gemini_model,
                google_api_key=settings.gemini_api_key,
                max_retries=1,
                timeout=30,
            )
        )
    if settings.groq_api_key:
        from langchain_groq import ChatGroq

        providers.append(
            ChatGroq(model=settings.groq_model, api_key=settings.groq_api_key, temperature=0, max_retries=1, timeout=30)
        )
    return providers


def default_model() -> Model:
    providers = _providers()

    def call(messages: list[BaseMessage], tools: list[dict]) -> AIMessage:
        if not providers:
            raise AppError("no_llm", "No LLM key is configured. Set GEMINI_API_KEY.", 503)
        specs = [{"type": "function", "function": tool} for tool in tools]
        for provider in providers:
            try:
                return provider.bind_tools(specs).invoke(messages)
            except Exception as err:  # noqa: BLE001 - any provider failure moves on to the next
                log.warning("model call failed: %s", err)
        raise AppError("llm_unavailable", "The assistant is busy or out of free quota. Please try again shortly.", 503)

    return call
