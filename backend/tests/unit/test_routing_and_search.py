"""Model routing, everyday words in searches, and weather ideas."""

import time
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace

import pytest
from langchain_core.messages import AIMessage, AIMessageChunk, HumanMessage

from app.agent.constraints import stated_minutes
from app.agent.replies import preview_reply
from app.core.errors import AppError
from app.features.catalog.schemas import SearchInput
from app.features.catalog.words import understand
from app.features.suggestions.service import weather_idea
from app.integrations.llm.provider import Route, rest_seconds, route_model
from app.integrations.weather import open_meteo
from app.integrations.weather.open_meteo import Weather, describe

QUOTA = "429 RESOURCE_EXHAUSTED. Please retry in 40s."


class FakeModel:
    def __init__(self, *answers):
        self.answers = list(answers)
        self.calls = 0

    def bind_tools(self, _):
        return self

    def stream(self, _):
        self.calls += 1
        answer = self.answers.pop(0) if len(self.answers) > 1 else self.answers[0]
        for part in answer if isinstance(answer, list) else [answer]:
            if isinstance(part, Exception):
                raise part
            yield AIMessageChunk(part)


def ask(model, messages=None):
    shown = []
    return str(model(messages or [HumanMessage("hi")], [], shown.append).text), "".join(shown)


def test_a_model_without_quota_is_skipped_until_it_returns():
    first, second = FakeModel(Exception(QUOTA)), FakeModel("ok")
    routes = [Route("a", first), Route("b", second)]
    model = route_model(routes)
    assert ask(model)[0] == ask(model)[0] == "ok"
    assert (first.calls, second.calls) == (1, 2)
    assert 38 < routes[0].ready_at - time.monotonic() < 42


def test_a_reply_that_breaks_off_is_not_mixed_with_the_next_one():
    model = route_model(
        [Route("a", FakeModel(["Half a rep", Exception("lost")])), Route("b", FakeModel("Whole reply"))]
    )
    assert ask(model) == ("Whole reply", "Half a rep")


def test_a_long_turn_moves_to_the_strong_model():
    small, strong = FakeModel("small"), FakeModel("strong")
    model = route_model([Route("s", small), Route("l", strong)], strong="l")
    assert ask(model)[0] == "small"
    assert ask(model, [HumanMessage("x"), *[AIMessage("step")] * 3])[0] == "strong"
    assert ask(model, [*[AIMessage("old")] * 3, HumanMessage("new")])[0] == "small"


def test_waits_for_quota_only_when_it_returns_soon():
    waited = []

    def sleep(seconds):
        waited.append(seconds)
        route.ready_at = 0

    route = Route("a", FakeModel(Exception("429 rate limit, try again in 5s"), "ok"))
    assert ask(route_model([route], sleep=sleep))[0] == "ok"
    assert 5 < waited[0] <= 6
    with pytest.raises(AppError, match="busy"):
        ask(route_model([Route("a", FakeModel(Exception(QUOTA)))], sleep=waited.append))
    assert len(waited) == 1


@pytest.mark.parametrize(
    ("error", "seconds"),
    [
        ("429 Please try again in 1m2.5s", 63.5),
        ("429 quota GenerateRequestsPerDayPerProject retry in 3s", 3600),
        ("429 slow down", 60),
        ("500 broken", 60),
    ],
)
def test_rest_time(error, seconds):
    assert rest_seconds(error) == seconds


@pytest.mark.parametrize(
    ("words", "terms", "expected"),
    [
        ("something spicy for dinner", [], {"min_spice": 3}),
        ("kuch teekha chahiye", [], {"min_spice": 3}),
        ("mild paneer dish", ["paneer"], {"max_spice": 1}),
        ("kuch meetha", [], {"cuisine": "Desserts"}),
        ("Sweet Express", ["sweet", "express"], {}),
        ("vegetarian biryani", ["biryani"], {"veg_only": True}),
        ("masala dosa", ["masala", "dosa"], {}),
    ],
)
def test_everyday_words_become_filters(words, terms, expected):
    found, query = understand(SearchInput(query=words))
    assert found == terms
    assert query.model_dump(exclude_none=True, exclude={"query"}) == expected


def test_explicit_filters_win_over_words():
    assert understand(SearchInput(query="spicy", min_spice=5))[1].min_spice == 5


def test_weather_changes_ideas_only_when_it_matters():
    def weather(feels, code=0):
        return Weather(feels, feels, *describe(code, True))

    assert weather_idea(None, "Baner") is None
    assert weather_idea(weather(26), "Baner") is None
    assert "Thunderstorm in Baner" in weather_idea(weather(35, 95), "Baner")[0]
    assert "Healthy" in weather_idea(weather(35), "Baner")[1]
    assert "cool" in weather_idea(weather(20), "Saket")[0]
    assert "chilly" in weather_idea(weather(12), "Saket")[0]


@pytest.mark.parametrize(
    ("code", "is_day", "sky"),
    [
        (0, True, "sun"),
        (1, False, "moon"),
        (3, True, "cloud"),
        (45, True, "fog"),
        (55, True, "rain"),
        (82, True, "rain"),
        (86, True, "snow"),
        (96, True, "storm"),
    ],
)
def test_weather_codes_have_a_sky(code, is_day, sky):
    assert describe(code, is_day)[0] == sky


def test_weather_is_asked_once_for_requests_at_the_same_moment(monkeypatch):
    calls = []

    def slow_answer(url, **kwargs):
        calls.append(kwargs["params"])
        time.sleep(0.05)
        now = {"temperature_2m": 19.7, "apparent_temperature": 21.3, "weather_code": 0, "is_day": 0}
        return SimpleNamespace(raise_for_status=lambda: SimpleNamespace(json=lambda: {"current": now}))

    monkeypatch.setattr(open_meteo.httpx2, "get", slow_answer)
    with ThreadPoolExecutor(4) as pool:
        answers = list(pool.map(lambda _: open_meteo.current_weather(1.0, 2.0), range(4)))
    assert len(calls) == 1
    assert answers == [Weather(20, 21, "moon", "clear sky")] * 4


def test_the_preview_says_when_it_is_slower_than_asked():
    assert stated_minutes("something in 30 minutes") == stated_minutes("within half an hour") == 30
    assert stated_minutes("30 idlis") is None
    cart = {"restaurantName": "A", "items": [], "total": 100, "etaMinutes": 34, "warnings": []}
    preview = {"cart": cart, "requires_large_order_confirmation": False, "delivery_address": "MG Road"}
    assert "longer than the 30 minutes" in preview_reply(preview, max_minutes=30)
    assert "zyada" in preview_reply(preview, True, 30)
    assert "longer" not in preview_reply(preview, max_minutes=40)
