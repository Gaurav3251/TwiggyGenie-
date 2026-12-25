"""What Genie knows before the conversation starts: past orders, the time of day and the weather."""

from sqlalchemy.orm import Session

from app.features.orders.service import usual_orders
from app.features.suggestions.service import area_weather, meal_now, weather_idea
from app.features.users.schemas import UserView


def remember(db: Session, user: UserView) -> str:
    meal, _, cuisines = meal_now()
    lines = [f"Now: {meal} time in India. Without other hints, {' or '.join(cuisines[:2])} suits it."]
    if weather := area_weather(user):
        idea = weather_idea(weather, user.area)
        suits = f" {' or '.join(idea[1])} suits it." if idea else ""
        lines.append(f"Live weather in {user.area}, {user.city}: {weather.celsius}°, {weather.label}.{suits}")
    usual = usual_orders(db, user)
    if usual:
        lines.append("Past orders, most frequent first:")
    for order in usual:
        items = ", ".join(f"{i.quantity} x {i.name} ({i.dish_id})" for i in order.items)
        lines.append(f"- {order.restaurant_name}: {items}; ordered {order.times}x")
    return "\n".join(lines)
