"""Counters for rate limits."""

from alembic import op

from app.features.limits.models import RateCounter

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # A fresh database already has the table from 0001, which creates every known model.
    RateCounter.__table__.create(op.get_bind(), checkfirst=True)


def downgrade() -> None:
    RateCounter.__table__.drop(op.get_bind(), checkfirst=True)
