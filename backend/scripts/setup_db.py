"""Creates the tables, loads the dataset and adds the demo accounts. Safe to run again.

python -m scripts.setup_db
"""

import json

from alembic import command
from alembic.config import Config
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert

from app.agent.checkpoints import get_checkpointer
from app.core.config import ROOT
from app.core.database import session_scope
from app.core.errors import AppError
from app.features.auth.service import create_user
from app.features.catalog.models import Dish, Restaurant
from app.features.users.schemas import ProfileInput

DATA = ROOT / "dataset" / "twiggy_genie_v1"
DEMO_PASSWORD = "twiggy-demo-123"  # public demo accounts, listed in the README
DEMOS = [
    ("demo-veg@example.com", {"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}),
    ("demo-jain@example.com", {"diet": "jain", "allergens": [], "city": "Mumbai", "budget": 600}),
    ("demo-nonveg@example.com", {"diet": "nonveg", "allergens": [], "city": "Hyderabad", "budget": 800}),
]


def _load(name: str) -> list[dict]:
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def main() -> None:
    command.upgrade(Config(str(ROOT / "backend" / "alembic.ini")), "head")
    checkpointer = get_checkpointer()
    checkpointer.setup()
    checkpointer.conn.close()

    with session_scope() as db:
        db.execute(insert(Restaurant).values(_load("restaurants.json")).on_conflict_do_nothing())
        dishes = _load("dishes.json")
        for start in range(0, len(dishes), 500):
            db.execute(insert(Dish).values(dishes[start : start + 500]).on_conflict_do_nothing())

    for email, profile in DEMOS:
        with session_scope() as db:
            try:
                create_user(db, email, DEMO_PASSWORD, ProfileInput.model_validate(profile))
            except AppError as err:
                if err.code != "email_taken":
                    raise

    with session_scope() as db:
        counts = [db.scalar(select(func.count()).select_from(table)) for table in (Restaurant, Dish)]
    print(f"Database ready: {counts[0]} restaurants, {counts[1]} dishes")


if __name__ == "__main__":
    main()
