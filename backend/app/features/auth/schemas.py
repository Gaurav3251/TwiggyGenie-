from pydantic import BaseModel, EmailStr, Field, model_validator

from app.features.users.schemas import ProfileInput, UserView


class Credentials(BaseModel):
    email: EmailStr = Field(max_length=200)
    password: str = Field(min_length=8, max_length=72)


# The most guessed passwords that are long enough to pass the length rule.
COMMON_PASSWORDS = {
    "password", "password1", "password123", "12345678", "123456789", "1234567890", "qwerty123", "qwertyuiop",
    "11111111", "iloveyou", "sunshine", "princess", "football", "welcome1", "admin123", "letmein123",
}  # fmt: skip


class Signup(Credentials):
    profile: ProfileInput

    @model_validator(mode="after")
    def hard_to_guess(self) -> "Signup":
        password = self.password.lower()
        email = self.email.lower()
        if password in COMMON_PASSWORDS or len(set(password)) == 1 or password in (email, email.split("@")[0]):
            raise ValueError("That password is too easy to guess")
        return self


class LogoutInput(BaseModel):
    everywhere: bool = False


class SessionView(BaseModel):
    token: str
    user: UserView


class TokenView(BaseModel):
    token: str
