import json

from langchain_core.messages import AIMessage, HumanMessage, ToolMessage

from app.agent.history import EMPTY_SEARCHES, HISTORY_TURNS, only_empty_searches, recent
from app.agent.prompts import RULES, system_prompt
from app.features.users.schemas import UserView

DISH = {"dish_id": "D1", "name": "Dosa", "price": 90, "veg_type": "veg", "spice_level": 2, "allergens": ["dairy"]}
SEARCH = {
    "results": [{"restaurant_id": "R1", "name": "A", "cuisine": "x", "rating": 4, "eta_minutes": 30, "dishes": [DISH]}],
    "total_restaurants": 1,
    "note": None,
}


def tool(name: str, data: dict) -> list:
    call = {"name": name, "args": {}, "id": name}
    return [AIMessage("", tool_calls=[call]), ToolMessage(json.dumps(data), tool_call_id=name, name=name)]


def contents(messages) -> list[dict]:
    return [json.loads(m.content) for m in messages if isinstance(m, ToolMessage)]


def test_older_results_are_shortened_but_dishes_can_still_be_ordered():
    talk = [HumanMessage("dosa"), *tool("search_restaurants", SEARCH), AIMessage("Dosa?"), HumanMessage("yes, that")]
    [brief] = contents(recent(talk))
    [restaurant] = brief["results"]
    assert restaurant["dishes"] == [{"dish_id": "D1", "name": "Dosa", "price": 90, "spice_level": 2}]
    assert restaurant["restaurant_id"] == "R1" and "cuisine" not in restaurant
    assert contents(talk) == [SEARCH], "the saved conversation must not change"


def test_results_of_the_current_turn_keep_every_detail():
    talk = [HumanMessage("hi"), AIMessage("Hello"), HumanMessage("dosa"), *tool("search_restaurants", SEARCH)]
    assert contents(recent(talk)) == [SEARCH]


def test_old_carts_and_menus_are_shortened_and_errors_are_kept():
    error = {"error": {"code": "closed", "message": "Closed"}}
    menu = {"restaurant_id": "R1", "name": "A", "city": "Pune", "dishes": [DISH], "hidden_unsafe_dishes": 3}
    talk = [HumanMessage("a"), *tool("preview_order", {"confirmation_id": "secret", "cart": {}})]
    talk += [*tool("get_menu", menu), *tool("add_to_cart", error), HumanMessage("b")]
    preview, brief_menu, kept = contents(recent(talk))
    assert "confirmation_id" not in preview and preview["done"]
    assert "hidden_unsafe_dishes" not in brief_menu and brief_menu["dishes"][0]["dish_id"] == "D1"
    assert kept == error


def test_searching_stops_only_when_every_search_was_empty():
    empty = tool("search_restaurants", {**SEARCH, "results": []})
    assert not only_empty_searches(empty * (EMPTY_SEARCHES - 1))
    assert only_empty_searches(empty * EMPTY_SEARCHES)
    assert not only_empty_searches([*tool("search_restaurants", SEARCH), *empty * EMPTY_SEARCHES])


def test_only_the_last_turns_are_sent():
    talk = [m for i in range(9) for m in (HumanMessage(str(i)), AIMessage("ok"))]
    sent = recent(talk)
    assert isinstance(sent[0], HumanMessage) and sum(isinstance(m, HumanMessage) for m in sent) == HISTORY_TURNS


def test_the_fixed_rules_come_before_anything_about_the_user():
    user = UserView.model_construct(diet="veg", allergens=["peanut"], city="Pune", address="Baner", budget=500)
    assert system_prompt(user, None, [], {"items": []}).startswith(RULES)
