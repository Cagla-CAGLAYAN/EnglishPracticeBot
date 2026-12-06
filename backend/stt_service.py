"""
Speech-to-text with Groq's hosted Whisper model.

The browser records the learner with MediaRecorder and posts the audio file here.
This works the same in every browser and inside the desktop app's WebView, where
the browser's own SpeechRecognition API is not available.
"""
import logging
from typing import Optional

from .config import settings

logger = logging.getLogger(__name__)

# MediaRecorder MIME type -> file name Groq accepts
_EXTENSIONS = {
    "audio/webm": "webm",
    "audio/ogg": "ogg",
    "audio/mp4": "mp4",
    "audio/x-m4a": "m4a",
    "audio/m4a": "m4a",
    "audio/mpeg": "mp3",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
}

# Whisper sometimes "hears" these in near-silence; treat them as nothing said
_SILENCE_HALLUCINATIONS = {
    "", "you", "thank you", "thank you.", "thanks for watching", "thanks for watching!",
    "thank you for watching", "thank you for watching.", "bye", "bye.", ".",
}

_client = None


class SttUnavailable(RuntimeError):
    """Raised when speech-to-text is not configured."""


def _groq():
    global _client
    if not settings.GROQ_API_KEY:
        raise SttUnavailable(
            "Speech recognition needs a Groq API key (GROQ_API_KEY). You can still type your answers."
        )
    if _client is None:
        from groq import Groq

        _client = Groq(api_key=settings.GROQ_API_KEY)
    return _client


def reset() -> None:
    """Forget the client, so the next request uses the current key."""
    global _client
    _client = None


def available() -> Optional[str]:
    """None when usable, otherwise the reason why not."""
    return None if settings.GROQ_API_KEY else "No GROQ_API_KEY set"


def transcribe(audio: bytes, content_type: str) -> str:
    if not audio:
        return ""
    base_type = (content_type or "audio/webm").split(";")[0].strip().lower()
    filename = "speech." + _EXTENSIONS.get(base_type, "webm")
    kwargs = {"model": settings.GROQ_STT_MODEL, "temperature": 0.0, "response_format": "json"}
    if settings.STT_LANGUAGE:
        kwargs["language"] = settings.STT_LANGUAGE
    result = _groq().audio.transcriptions.create(file=(filename, audio), **kwargs)
    text = (getattr(result, "text", "") or "").strip()
    if text.lower().strip(" .!") in {h.strip(" .!") for h in _SILENCE_HALLUCINATIONS}:
        return ""
    return text
