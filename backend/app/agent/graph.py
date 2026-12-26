"""router -> agent <-> tools -> confirm. place_order is reachable only through the confirm node."""

import json
import logging
import uuid

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage, ToolMessage
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime
from langgraph.types import interrupt

from app.agent import replies
from app.agent.constraints import stated_allergens, stated_diet, stated_minutes
from app.agent.history import cart_needs_preview, human_indexes, only_empty_searches, recent
from app.agent.prompts import system_prompt
from app.agent.state import Pending, State, Turn
from app.integrations.llm.provider import Model
from app.integrations.mcp_client.toolbox import ToolResult

log = logging.getLogger(__name__)

MAX_MODEL_CALLS_PER_TURN = 7
RESTRICTED_TOOLS = ("search_restaurants", "get_menu", "add_to_cart", "preview_order")


def _call_tool(turn: Turn, name: str, args: dict) -> ToolResult:
    call_id = str(uuid.uuid4())
    turn.emit({"type": "tool_start", "id": call_id, "name": name, "args": args})
    try:
        result = turn.toolbox.call(name, args)
    except Exception:  # an unanswered tool call would break the conversation history
        log.exception("tool call failed")
        result = ToolResult(False, {"error": {"code": "tool_failed", "message": "The tool could not be reached"}})
    turn.emit({"type": "tool_end", "id": call_id, "name": name, "ok": result.ok, "result": result.data})
    return result


def _reply(turn: Turn, text: str) -> AIMessage:
    turn.emit({"type": "message", "text": text})
    return AIMessage(text)


def _constraints(message: str) -> dict:
    found: dict = {"allergens": stated_allergens(message), "diet": stated_diet(message)}
    if minutes := stated_minutes(message):
        found["max_minutes"] = minutes
    if (hinglish := replies.is_hinglish(message)) is not None:
        found["hinglish"] = hinglish
    return found


def _last_exchange(messages: list[BaseMessage]) -> tuple[str, str]:
    """The user's latest message and what Genie said just before it."""
    latest = human_indexes(messages)[-1]
    before = (str(m.text) for m in reversed(messages[:latest]) if isinstance(m, AIMessage) and m.text)
    return str(messages[latest].content), next(before, "")


def build_graph(model: Model, checkpointer: BaseCheckpointSaver):
    def router(state: State, runtime: Runtime[Turn]) -> dict:
        """Code-only shortcuts, so simple messages cost no LLM call."""
        turn = runtime.context
        message = str(state["messages"][-1].content)
        update = _constraints(message)
        if replies.is_track_request(message):
            result = _call_tool(turn, "track_order", {})
            hinglish = update.get("hinglish", state.get("hinglish", False))
            text = replies.status_reply(result.data, hinglish) if result.ok else result.data["error"]["message"]
            return {**update, "messages": [_reply(turn, text)]}
        if replies.is_make_it_n(message) and not turn.toolbox.call("view_cart", {}).data.get("items"):
            return {
                **update,
                "messages": [_reply(turn, "Your cart is empty. Which dish would you like, and how many?")],
            }
        return update

    def agent(state: State, runtime: Runtime[Turn]) -> dict:
        turn = runtime.context
        messages = state["messages"]
        since_user = messages[human_indexes(messages)[-1] :]
        steps = sum(isinstance(m, AIMessage) for m in since_user)
        if steps >= MAX_MODEL_CALLS_PER_TURN:
            text = "I could not finish that. Could you say it more simply, for example the dish you want?"
            return {"messages": [_reply(turn, text)]}
        cart = turn.toolbox.call("view_cart", {}).data
        # place_order is never offered to the model: only the confirm node calls it.
        tools = [t for t in turn.toolbox.specs if t["name"] != "place_order"]
        if steps == MAX_MODEL_CALLS_PER_TURN - 1 or only_empty_searches(since_user):
            tools = []  # time to answer with what has been found
        prompt = system_prompt(turn.user, state.get("diet"), state.get("allergens", []), cart, turn.memory)
        # A changed cart is always shown as a real preview, never as a summary the model wrote itself.
        preview_due = bool(cart.get("items")) and cart_needs_preview(since_user)

        def stream(text: str) -> None:
            if not preview_due:
                turn.emit({"type": "delta", "text": text})

        response = model([SystemMessage(prompt), *recent(messages)], tools, stream)
        if preview_due and not response.tool_calls:
            return {
                "messages": [AIMessage("", tool_calls=[{"name": "preview_order", "args": {}, "id": str(uuid.uuid4())}])]
            }
        if not response.tool_calls:
            turn.emit({"type": "message", "text": str(response.text)})
        return {"messages": [response]}

    def tools(state: State, runtime: Runtime[Turn]) -> dict:
        turn = runtime.context
        messages: list[BaseMessage] = []
        pending: Pending | None = None
        preview: dict | None = None
        available = {t["name"] for t in turn.toolbox.specs}

        for call in state["messages"][-1].tool_calls:
            name, args = call["name"], dict(call["args"])
            if name in RESTRICTED_TOOLS:  # restrictions come from code, never from what the model passed
                stated = list(dict.fromkeys([*(args.get("exclude_allergens") or []), *state.get("allergens", [])]))
                if stated:
                    args["exclude_allergens"] = stated
                if state.get("diet"):
                    args["diet"] = state["diet"]
            if args.get("replace_cart") and not replies.allows_cart_replace(*_last_exchange(state["messages"])):
                args["replace_cart"] = False  # the service then tells the model to ask the user
            if name == "place_order" or name not in available:
                result = ToolResult(False, {"error": {"code": "not_allowed", "message": "That tool is not available"}})
            elif name == "cancel_order" and not replies.wants_cancel_order(_last_exchange(state["messages"])[0]):
                result = ToolResult(
                    False, {"error": {"code": "not_requested", "message": "The user did not ask to cancel an order"}}
                )
            else:
                result = _call_tool(turn, name, args)

            if result.ok and name == "preview_order":
                preview = result.data
                pending = {
                    "confirmation_id": preview["confirmation_id"],
                    "total": preview["cart"]["total"],
                    "large": preview["requires_large_order_confirmation"],
                    "asked_twice": False,
                }
            if result.ok and name == "add_to_cart":  # a later cart change makes an earlier preview out of date
                pending = preview = None
            content = json.dumps(result.data, ensure_ascii=False)
            messages.append(ToolMessage(content=content, tool_call_id=call["id"], name=name))

        if preview:
            messages.append(
                _reply(turn, replies.preview_reply(preview, state.get("hinglish", False), state.get("max_minutes")))
            )
            turn.emit(
                {
                    "type": "awaiting_confirmation",
                    "total": preview["cart"]["total"],
                    "large": preview["requires_large_order_confirmation"],
                }
            )
        return {"messages": messages, "pending": pending}

    def confirm(state: State, runtime: Runtime[Turn]) -> dict:
        """Waits for the user. Nothing may happen before interrupt(): this node runs again on resume."""
        message = interrupt("confirm_order")
        turn = runtime.context
        pending = state["pending"]
        said = HumanMessage(message)
        hinglish = state.get("hinglish", False)

        if replies.is_no(message):
            text = replies.declined_reply(hinglish)
            return {"pending": None, "messages": [said, _reply(turn, text)]}
        if not replies.is_yes(message):
            return {"pending": None, "messages": [said], **_constraints(message)}

        if pending["large"] and not pending["asked_twice"]:
            turn.emit({"type": "awaiting_confirmation", "total": pending["total"], "large": True})
            return {
                "pending": {**pending, "asked_twice": True},
                "messages": [said, _reply(turn, replies.large_order_reply(pending["total"], hinglish))],
            }
        args = {"confirmation_id": pending["confirmation_id"]}
        if pending["large"]:
            args["confirm_large_order"] = True
        result = _call_tool(turn, "place_order", args)
        if not result.ok:
            text = f"I could not place it: {result.data['error']['message']}"
            return {"pending": None, "messages": [said, _reply(turn, text)]}
        turn.emit({"type": "order_placed", "orderId": result.data["orderId"]})
        return {"pending": None, "messages": [said, _reply(turn, replies.order_reply(result.data, hinglish))]}

    def after_confirm(state: State) -> str:
        if state.get("pending"):  # ask again
            return "confirm"
        return "agent" if isinstance(state["messages"][-1], HumanMessage) else END

    graph = StateGraph(State, context_schema=Turn)
    graph.add_node("router", router)
    graph.add_node("agent", agent)
    graph.add_node("tools", tools)
    graph.add_node("confirm", confirm)
    graph.add_edge(START, "router")
    graph.add_conditional_edges(
        "router", lambda s: END if isinstance(s["messages"][-1], AIMessage) else "agent", ["agent", END]
    )
    graph.add_conditional_edges("agent", lambda s: "tools" if s["messages"][-1].tool_calls else END, ["tools", END])
    graph.add_conditional_edges("tools", lambda s: "confirm" if s.get("pending") else "agent", ["confirm", "agent"])
    graph.add_conditional_edges("confirm", after_confirm, ["confirm", "agent", END])
    return graph.compile(checkpointer=checkpointer)
