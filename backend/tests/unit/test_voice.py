import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.agent import replies
from app.agent.constraints import stated_allergens, stated_diet, stated_minutes
from app.core.config import get_settings
from app.core.errors import AppError
from app.core.middleware import MAX_AUDIO_BYTES, BodyLimitMiddleware
from app.integrations.speech import whisper


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("मुझे मूंगफली से एलर्जी है", ["peanut"]),
        ("mujhe mungfali se allergy hai", ["peanut"]),
        ("बिना दूध के कुछ दिखाओ", ["dairy"]),
        ("kaju ke bina korma", ["tree_nut"]),
        ("अंडे नहीं चाहिए", ["egg"]),
        ("मुझे मूंगफली और दूध से एलर्जी है", ["dairy", "peanut"]),
        ("मुझे मसाला डोसा चाहिए", []),
        ("mujhe paneer chahiye, der nahi", []),
    ],
)
def test_allergies_said_in_hindi(text, expected):
    assert sorted(stated_allergens(text)) == expected


def test_diet_and_time_said_in_hindi():
    assert stated_diet("मैं शाकाहारी हूँ") == stated_diet("main veg hoon") == stated_diet("प्योर वेज खाना") == "veg"
    assert stated_diet("जैन खाना चाहिए") == "jain"
    assert stated_diet("I am non-vegetarian") is None and stated_diet("मैं नॉन वेज हूँ") is None
    assert stated_minutes("30 मिनट में कुछ") == stated_minutes("आधे घंटे में") == 30


@pytest.mark.parametrize("text", ["हाँ", "हां।", "जी हां", "ठीक है", "ऑर्डर कर दो", "Yes."])
def test_yes_said_aloud(text):
    assert replies.is_yes(text) and not replies.is_no(text)


@pytest.mark.parametrize("text", ["नहीं", "मत करो।", "रहने दो", "अभी नहीं"])
def test_no_said_aloud(text):
    assert replies.is_no(text) and not replies.is_yes(text)


def test_cancelling_said_aloud():
    assert replies.wants_cancel_order("मेरा ऑर्डर कैंसिल कर दो")
    assert not replies.wants_cancel_order("मेरा ऑर्डर कैंसिल मत करो")
    assert replies.is_track_request("मेरा ऑर्डर कहां है")


@pytest.fixture
def answers(monkeypatch):
    """Answers Whisper would give, in order. Records which model and language each request used."""
    queue, asked = [], []

    def ask(model, audio, extension, language):
        asked.append((model, extension, language))
        answer = queue.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer

    monkeypatch.setattr(whisper, "_ask", ask)
    monkeypatch.setattr(get_settings(), "groq_api_key", "test")
    return queue, asked


def test_hindi_taken_for_urdu_is_heard_again_as_hindi(answers):
    queue, asked = answers
    queue += [{"language": "Urdu", "text": "x"}, {"language": "Hindi", "text": " मुझे डोसा चाहिए "}]
    assert whisper.transcribe(b"a", "audio/webm;codecs=opus") == "मुझे डोसा चाहिए"
    assert [language for *_, language in asked] == [None, "hi"] and asked[0][1] == "webm"


def test_the_second_model_takes_over_and_then_it_gives_up(answers):
    queue, asked = answers
    queue += [RuntimeError("429"), {"language": "English", "text": "one dosa"}]
    assert whisper.transcribe(b"a", "audio/mp4") == "one dosa"
    assert asked[0][0] != asked[1][0]
    queue += [RuntimeError("429"), RuntimeError("429")]
    with pytest.raises(AppError, match="busy"):
        whisper.transcribe(b"a", "audio/mp4")


def test_silence_is_not_turned_into_words(answers):
    queue, _ = answers
    queue.append({"language": "English", "text": "Thank you.", "segments": [{"no_speech_prob": 0.9}]})
    assert whisper.transcribe(b"a", "audio/webm") == ""


def test_other_files_are_refused(answers):
    with pytest.raises(AppError, match="not supported"):
        whisper.transcribe(b"a", "text/html")


def test_only_recordings_may_be_larger():
    app = FastAPI()
    app.add_middleware(BodyLimitMiddleware, limit=100)
    client = TestClient(app)
    assert client.post("/api/voice", content=b"a" * 5000).status_code == 404
    assert client.post("/api/voice", content=b"a" * (MAX_AUDIO_BYTES + 1)).status_code == 413
    assert client.post("/api/chat", content=b"a" * 5000).status_code == 413
