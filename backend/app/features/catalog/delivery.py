"""Delivery time estimates and opening hours."""

from datetime import UTC, datetime
from math import asin, cos, radians, sin, sqrt

ROAD_FACTOR = 1.3  # roads are longer than a straight line
SPEED_KMPH = 20


def distance_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    d_lat, d_lng = radians(lat2 - lat1), radians(lng2 - lng1)
    h = sin(d_lat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(d_lng / 2) ** 2
    return 2 * 6371 * asin(sqrt(h))


def eta_minutes(prep_minutes: int, lat1: float, lng1: float, lat2: float, lng2: float) -> int:
    return round(prep_minutes + distance_km(lat1, lng1, lat2, lng2) * ROAD_FACTOR / SPEED_KMPH * 60)


def is_within_hours(open_hours: str, now: datetime | None = None) -> bool:
    """open_hours looks like "18:00-02:00" and is in Indian Standard Time."""
    start, end = (int(h) * 60 + int(m) for h, m in (part.split(":") for part in open_hours.split("-")))
    utc = (now or datetime.now(UTC)).astimezone(UTC)
    ist = (utc.hour * 60 + utc.minute + 330) % 1440
    return start <= ist < end if start <= end else ist >= start or ist < end
