"""
What the desktop app can change while it runs: the Groq API key.

The key is checked with Groq, written to the app's .env file (in the user's data folder,
see desktop/launcher.py) and used at once, without a restart.
"""
import logging
import re
from pathlib import Path

from . import stt_service
from .ai_service import reset_ai_service
from .config import ENV_FILE, settings

logger = logging.getLogger(__name__)


class KeyRejected(ValueError):
    """The key is malformed or Groq refused it."""


def _check_with_groq(key: str) -> None:
    from groq import AuthenticationError, Groq

    try:
        Groq(api_key=key, timeout=15, max_retries=0).models.list()
    except AuthenticationError as exc:
        raise KeyRejected("Groq didn't accept this key. Copy it again from console.groq.com/keys.") from exc


def _write_env(values: dict) -> None:
    path = Path(ENV_FILE)
    lines = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
    pending = dict(values)
    for i, line in enumerate(lines):
        name = line.split("=", 1)[0].strip()
        if name in pending:
            lines[i] = f"{name}={pending.pop(name)}"
    lines += [f"{name}={value}" for name, value in pending.items()]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def save_groq_key(key: str) -> None:
    key = key.strip()
    if not re.fullmatch(r"gsk_[A-Za-z0-9]{20,}", key):
        raise KeyRejected("That doesn't look like a Groq key. It starts with gsk_.")
    _check_with_groq(key)
    _write_env({"GROQ_API_KEY": key, "AI_PROVIDER": "groq"})
    settings.GROQ_API_KEY = key
    settings.AI_PROVIDER = "groq"
    reset_ai_service()
    stt_service.reset()
    logger.info("Groq key saved to %s", ENV_FILE)
