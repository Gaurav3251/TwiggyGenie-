"""The order simulator: status is a function of elapsed time, so no worker is needed."""

from datetime import UTC, datetime

FLOW = ("PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED")


def order_status(
    placed_at: datetime, cancelled_at: datetime | None, step_seconds: int, now: datetime | None = None
) -> str:
    if cancelled_at:
        return "CANCELLED"
    step = int(((now or datetime.now(UTC)) - placed_at).total_seconds() // step_seconds)
    return FLOW[min(max(step, 0), len(FLOW) - 1)]


def can_cancel(status: str) -> bool:
    return status in FLOW[:3]
