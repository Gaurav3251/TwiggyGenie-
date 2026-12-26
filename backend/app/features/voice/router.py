from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.errors import AppError
from app.features.auth.dependencies import current_user
from app.features.limits import service as limits
from app.features.users.schemas import UserView
from app.integrations.speech.whisper import transcribe

router = APIRouter(tags=["voice"])

MAX_TEXT = 500  # the longest chat message


class Heard(BaseModel):
    text: str


async def _recording(request: Request) -> bytes:
    return await request.body()


@router.post("/voice")
def voice(
    request: Request,
    audio: bytes = Depends(_recording),
    user: UserView = Depends(current_user),
    db: Session = Depends(get_db),
) -> Heard:
    """Turns a short recording into text. The user checks the text before it is sent to Genie."""
    if not audio:
        raise AppError("no_speech", "I did not hear anything. Try again.")
    settings = get_settings()
    busy = "Today's voice limit is reached"
    limits.hit(db, f"voice:{user.id}", settings.voice_per_user_day, limits.DAY, busy)
    limits.hit(db, "voice:everyone", settings.voice_total_day, limits.DAY, busy)
    text = transcribe(audio, request.headers.get("content-type", ""))
    if not text:
        raise AppError("no_speech", "I did not hear anything. Try again.")
    return Heard(text=text[:MAX_TEXT])
