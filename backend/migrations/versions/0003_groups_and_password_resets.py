"""Group orders and password reset links."""

from alembic import op

from app.features.auth.models import PasswordReset
from app.features.groups.models import GroupItem, GroupOrder

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

TABLES = (PasswordReset, GroupOrder, GroupItem)


def upgrade() -> None:
    for model in TABLES:
        model.__table__.create(op.get_bind(), checkfirst=True)


def downgrade() -> None:
    for model in reversed(TABLES):
        model.__table__.drop(op.get_bind(), checkfirst=True)
