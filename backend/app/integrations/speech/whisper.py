"""Speech to text with Whisper on Groq's free tier. The recording is sent on and never stored here."""

import logging

import httpx2

from app.core.config import get_settings
from app.core.errors import AppError

log = logging.getLogger(__name__)

URL = "https://api.groq.com/openai/v1/audio/transcriptions"
# Browsers record in different formats. The service reads the format from the file name.
FORMATS = {"audio/webm": "webm", "audio/mp4": "mp4", "audio/ogg": "ogg", "audio/wav": "wav", "audio/mpeg": "mp3"}
# Shows the spelling of words it would otherwise guess: dish names, and Hindi mixed into English.
HINT = (
    "Food order in English or Hinglish. Bhai, kuch teekha khilao 300 rupees ke andar. Mujhe paneer butter masala, "
    "masala dosa, idli, vada, upma, biryani, dal makhani, naan, chole bhature, pav bhaji, momos, gulab jamun chahiye. "
    "No peanuts, I'm vegetarian. Jain khana. Haan, order kar do. Make it two."
)
LANGUAGES = ("english", "hindi")
SILENCE = 0.6


def _ask(model: str, audio: bytes, extension: str, language: str | None) -> dict:
    fields = {"model": model, "prompt": HINT, "response_format": "verbose_json", "temperature": "0"}
    if language:
        fields["language"] = language
    response = httpx2.post(
        URL,
        headers={"Authorization": f"Bearer {get_settings().groq_api_key}"},
        data=fields,
        files={"file": (f"speech.{extension}", audio)},
        timeout=20,
    )
    return response.raise_for_status().json()


def _heard(result: dict) -> str:
    """The words, without the ones the model makes up for silence."""
    segments = result.get("segments") or []
    if segments and all(s.get("no_speech_prob", 0) > SILENCE for s in segments):
        return ""
    return str(result.get("text") or "").strip()


def transcribe(audio: bytes, content_type: str) -> str:
    settings = get_settings()
    extension = FORMATS.get(content_type.split(";")[0].strip().lower())
    if not extension:
        raise AppError("unsupported_audio", "This recording format is not supported", 415)
    if not settings.groq_api_key:
        raise AppError("voice_unavailable", "Voice recognition is not set up", 503)
    for model in (name.strip() for name in settings.speech_models.split(",")):  # each has its own free quota
        try:
            result = _ask(model, audio, extension, None)
            if str(result.get("language", "")).lower() not in LANGUAGES:  # spoken Hindi is often taken for Urdu
                result = _ask(model, audio, extension, "hi")
            return _heard(result)
        except Exception as err:  # noqa: BLE001 - the next model may still work
            log.warning("%s could not transcribe: %s", model, str(err)[:200])
    raise AppError("voice_unavailable", "Voice recognition is busy right now", 503)
