from sqlalchemy.orm import Session

from app.features.users.areas import AREAS
from app.features.users.models import User
from app.features.users.schemas import ProfileInput, UserView


def profile_columns(profile: ProfileInput) -> dict:
    areas = AREAS[profile.city]
    area = next((a for a in areas if a["name"] == profile.area), areas[0])
    return {
        "diet": profile.diet,
        "allergens": list(profile.allergens),
        "city": profile.city,
        "budget": profile.budget,
        "address": (profile.address or "").strip() or f"{area['name']}, {profile.city}",
        "lat": area["lat"],
        "lng": area["lng"],
    }


def to_view(user: User) -> UserView:
    return UserView.model_validate(user, from_attributes=True)


def update_profile(db: Session, user_id: int, profile: ProfileInput) -> UserView:
    user = db.get_one(User, user_id)
    for column, value in profile_columns(profile).items():
        setattr(user, column, value)
    db.commit()
    return to_view(user)
