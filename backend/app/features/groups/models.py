from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class GroupOrder(Base):
    __tablename__ = "group_orders"
    __table_args__ = (Index("group_orders_host_idx", "host_id"),)

    code: Mapped[str] = mapped_column(Text, primary_key=True)
    host_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    restaurant_id: Mapped[str] = mapped_column(ForeignKey("restaurants.id"))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class GroupItem(Base):
    __tablename__ = "group_items"
    __table_args__ = (Index("group_items_group_idx", "group_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    group_code: Mapped[str] = mapped_column(ForeignKey("group_orders.code", ondelete="CASCADE"))
    key: Mapped[str] = mapped_column(Text)  # known only to the friend who added it, so only they can remove it
    guest: Mapped[str] = mapped_column(Text)
    dish_id: Mapped[str] = mapped_column(ForeignKey("dishes.id"))
    quantity: Mapped[int]
