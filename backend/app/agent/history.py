"""The part of the conversation the model sees. The full conversation stays saved; only what is sent is shortened."""

import json

from langchain_core.messages import BaseMessage, HumanMessage, ToolMessage

HISTORY_TURNS = 5
EMPTY_SEARCHES = 4
CART_TOOLS = ("add_to_cart", "view_cart", "preview_order")
_DISH_FIELDS = ("dish_id", "name", "price", "spice_level")  # enough for "the second one" or "something less spicy"
_RESTAURANT_FIELDS = ("restaurant_id", "name", "eta_minutes")


def human_indexes(messages: list[BaseMessage]) -> list[int]:
    return [i for i, m in enumerate(messages) if isinstance(m, HumanMessage)]


def _brief_restaurant(restaurant: dict) -> dict:
    dishes = [{k: d[k] for k in _DISH_FIELDS if k in d} for d in restaurant["dishes"]]
    return {**{k: restaurant[k] for k in _RESTAURANT_FIELDS if k in restaurant}, "dishes": dishes}


def _brief(message: ToolMessage) -> ToolMessage:
    """An older tool result without the details nobody asks about later. Errors stay as they were."""
    data = json.loads(str(message.content))
    if "error" in data:
        return message
    if message.name in CART_TOOLS:
        data = {"done": True, "note": "The current cart is in the system message"}
    elif message.name == "search_restaurants":
        data = {"results": [_brief_restaurant(r) for r in data["results"]]}
    elif message.name == "get_menu":
        data = _brief_restaurant(data)
    else:
        return message
    return message.model_copy(update={"content": json.dumps(data, ensure_ascii=False)})


def only_empty_searches(this_turn: list[BaseMessage]) -> bool:
    """True once several searches in a turn have all found nothing: more would only cost time and tokens."""
    searches = [m for m in this_turn if isinstance(m, ToolMessage) and m.name == "search_restaurants"]
    return len(searches) >= EMPTY_SEARCHES and not any(json.loads(str(m.content)).get("results") for m in searches)


def cart_needs_preview(this_turn: list[BaseMessage]) -> bool:
    """True when the cart changed in this turn and no preview was tried after that."""
    results = [m for m in this_turn if isinstance(m, ToolMessage) and m.name in ("add_to_cart", "preview_order")]
    if not results or results[-1].name == "preview_order":
        return False
    return any("error" not in json.loads(str(m.content)) for m in results if m.name == "add_to_cart")


def recent(messages: list[BaseMessage]) -> list[BaseMessage]:
    """The last few turns, starting at a user message so tool calls stay paired. Only this turn is in full detail."""
    starts = human_indexes(messages)
    first = starts[-HISTORY_TURNS] if len(starts) >= HISTORY_TURNS else 0
    latest = starts[-1] if starts else 0
    older = [_brief(m) if isinstance(m, ToolMessage) else m for m in messages[first:latest]]
    return [*older, *messages[latest:]]
