"""Live weather from Open-Meteo: free, no key, data under CC BY 4.0.

Only the coordinates of a preset delivery area are sent, never the user's address.
"""

import logging
import time
from collections import defaultdict
from dataclasses import dataclass
from threading import Lock
from typing import Literal

import httpx2

log = logging.getLogger(__name__)

URL = "https://api.open-meteo.com/v1/forecast"
FIELDS = "temperature_2m,apparent_temperature,weather_code,is_day"
KEEP_SECONDS = 900  # the service itself updates every 15 minutes
RETRY_SECONDS = 60
Sky = Literal["sun", "moon", "cloud", "fog", "rain", "snow", "storm"]


@dataclass(frozen=True)
class Weather:
    celsius: int
    feels_like: int
    sky: Sky
    label: str

    @property
    def wet(self) -> bool:
        return self.sky in ("rain", "snow", "storm")


def describe(code: int, is_day: bool) -> tuple[Sky, str]:
    """The sky for a WMO weather code."""
    if code >= 95:
        return "storm", "thunderstorm"
    if code in (71, 73, 75, 77, 85, 86):
        return "snow", "snow"
    if code >= 61:
        return "rain", "rain"
    if code >= 51:
        return "rain", "drizzle"
    if code in (45, 48):
        return "fog", "fog"
    if code == 3:
        return "cloud", "cloudy"
    if code == 2:
        return "cloud", "partly cloudy"
    return ("sun", "sunny") if is_day else ("moon", "clear sky")


_cache: dict[tuple[float, float], tuple[float, Weather | None]] = {}
_locks: defaultdict[tuple[float, float], Lock] = defaultdict(Lock)


def current_weather(lat: float, lng: float) -> Weather | None:
    """None when the service cannot be reached: food must never depend on it."""
    # Requests for one area wait for each other, so a page that loads twice asks once and both get the answer.
    with _locks[lat, lng]:
        expires, weather = _cache.get((lat, lng), (0, None))
        if time.monotonic() < expires:
            return weather
        try:
            params = {"latitude": lat, "longitude": lng, "current": FIELDS}
            now = httpx2.get(URL, params=params, timeout=4).raise_for_status().json()["current"]
            sky, label = describe(now["weather_code"], bool(now["is_day"]))
            weather, keep = (
                Weather(round(now["temperature_2m"]), round(now["apparent_temperature"]), sky, label),
                KEEP_SECONDS,
            )
        except Exception as err:  # noqa: BLE001
            log.warning("weather unavailable: %s", err)
            weather, keep = None, RETRY_SECONDS
        _cache[lat, lng] = (time.monotonic() + keep, weather)
        return weather
