import json
from pathlib import Path

import pytest

from app.features.catalog.delivery import distance_km
from app.features.users.areas import AREAS

RESTAURANTS = json.loads(
    (Path(__file__).parents[3] / "dataset/twiggy_genie_v1/restaurants.json").read_text(encoding="utf-8")
)


@pytest.mark.parametrize("city", AREAS)
def test_every_area_is_unique_and_close_to_a_restaurant(city):
    areas = AREAS[city]
    assert len({a["name"] for a in areas}) == len({(a["lat"], a["lng"]) for a in areas}) == len(areas)
    nearby = [r for r in RESTAURANTS if r["city"] == city]
    for a in areas:
        assert min(distance_km(a["lat"], a["lng"], r["lat"], r["lng"]) for r in nearby) < 6, a["name"]
