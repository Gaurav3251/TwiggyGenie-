from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from app.features.users.schemas import ProfileInput, UserView


class Credentials(BaseModel):
    email: EmailStr = Field(max_length=200)
    password: str = Field(min_length=8, max_length=72)


# The most guessed passwords that are long enough to pass the length rule.
COMMON_PASSWORDS = {
    "password", "password1", "password123", "12345678", "123456789", "1234567890", "qwerty123", "qwertyuiop",
    "11111111", "iloveyou", "sunshine", "princess", "football", "welcome1", "admin123", "letmein123",
}  # fmt: skip


def _check_guessable(password: str) -> None:
    if password.lower() in COMMON_PASSWORDS or len(set(password)) == 1:
        raise ValueError("That password is too easy to guess")


class Signup(Credentials):
    profile: ProfileInput

    @model_validator(mode="after")
    def hard_to_guess(self) -> "Signup":
        email = self.email.lower()
        if self.password.lower() in (email, email.split("@")[0]):
            raise ValueError("That password is too easy to guess")
        _check_guessable(self.password)
        return self


class ForgotInput(BaseModel):
    email: EmailStr = Field(max_length=200)


class ResetInput(BaseModel):
    token: str = Field(max_length=100)
    password: str = Field(min_length=8, max_length=72)

    @field_validator("password")
    @classmethod
    def hard_to_guess(cls, value: str) -> str:
        _check_guessable(value)
        return value


class LogoutInput(BaseModel):
    everywhere: bool = False


class SessionView(BaseModel):
    token: str
    user: UserView


class TokenView(BaseModel):
    token: str
