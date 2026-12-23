from pydantic import BaseModel, EmailStr, Field

from app.features.users.schemas import ProfileInput, UserView


class Credentials(BaseModel):
    email: EmailStr = Field(max_length=200)
    password: str = Field(min_length=8, max_length=72)


class Signup(Credentials):
    profile: ProfileInput


class SessionView(BaseModel):
    token: str
    user: UserView


class TokenView(BaseModel):
    token: str
