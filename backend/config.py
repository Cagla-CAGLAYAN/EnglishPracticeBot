"""Application settings, read from environment variables / .env file."""
import os
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict

# The desktop app points this at a .env in the user's data folder
ENV_FILE = os.getenv("EPB_ENV_FILE", ".env")


class Settings(BaseSettings):
    # "groq" (cloud, free API key) or "ollama" (local, offline)
    AI_PROVIDER: str = "groq"

    # Groq
    GROQ_API_KEY: str = ""
    # llama-3.3-70b-versatile was retired on Groq; gpt-oss-120b follows the edit rules best
    GROQ_MODEL: str = "openai/gpt-oss-120b"
    GROQ_REASONING_EFFORT: str = "low"  # for reasoning models; "low" keeps replies fast

    # Speech-to-text (Groq Whisper). Needs GROQ_API_KEY even when AI_PROVIDER=ollama.
    GROQ_STT_MODEL: str = "whisper-large-v3-turbo"
    # Natural voices made by Groq (the website's only natural voices). The model's terms
    # must be accepted once in the Groq console. Free plan: about 100 replies a day per key.
    GROQ_TTS_MODEL: str = "canopylabs/orpheus-v1-english"
    STT_LANGUAGE: str = "en"

    # Ollama
    OLLAMA_HOST: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "llama3.1:8b"

    # Password gate. Empty = no gate (desktop app, local use).
    SITE_PASSWORD: str = ""
    SESSION_SECRET: str = ""   # signs the login cookie; derived from SITE_PASSWORD when empty
    SESSION_DAYS: int = 30

    # Generation
    TEMPERATURE: float = 0.8
    MAX_TOKENS: int = 1024  # reasoning models count their thinking in this budget
    HISTORY_LIMIT: int = 12  # how many previous messages are sent to the model

    # Local neural text-to-speech (optional; the browser voice works without them)
    KOKORO_MODEL_PATH: str = "models/kokoro/kokoro-v1.0.onnx"
    KOKORO_VOICES_PATH: str = "models/kokoro/voices-v1.0.bin"
    SUPERTONIC_MODEL_DIR: str = "models/supertonic-3"
    TTS_AUTO_DOWNLOAD: bool = True  # download missing model files on first use

    # Set by the desktop app: lets the learner paste the API key in Settings
    DESKTOP: bool = False

    # Server
    APP_HOST: str = "127.0.0.1"
    APP_PORT: int = 8000
    ALLOWED_ORIGINS: str = "http://localhost:8000,http://127.0.0.1:8000"

    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def allowed_origins_list(self) -> List[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]


settings = Settings()
