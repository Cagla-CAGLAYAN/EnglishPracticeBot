"""
Natural text-to-speech engines:

- Kokoro 1.0     (kokoro-onnx)  - runs on this computer, 28 English voices (US + UK)
- Supertonic 3   (supertonic)   - runs on this computer, 10 voices (F1-F5, M1-M5)
- Groq Orpheus   (groq)         - made on Groq's servers with the app's Groq key, 6 voices;
                                  the only natural voices on the website

The browser's own speechSynthesis is still available in the frontend; these engines
are optional and are loaded lazily on first use. Only one engine is kept in memory
at a time to keep RAM usage low.
"""
import gc
import io
import logging
import threading
import urllib.request
from pathlib import Path
from typing import Dict, List, Optional

from .config import settings

logger = logging.getLogger(__name__)

PROJECT_DIR = Path(__file__).resolve().parent.parent

KOKORO_RELEASE_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"

KOKORO_ACCENTS = {"a": ("US", "en-us"), "b": ("UK", "en-gb")}
KOKORO_GENDERS = {"f": "female", "m": "male"}
KOKORO_DEFAULT_VOICE = "af_heart"

SUPERTONIC_DEFAULT_VOICE = "F1"


def _resolve(path: str) -> Path:
    p = Path(path)
    return p if p.is_absolute() else PROJECT_DIR / p


def _to_wav_bytes(audio, sample_rate: int) -> bytes:
    # numpy and soundfile come with the voice packages, which the hosted version leaves out
    import numpy as np
    import soundfile as sf

    buffer = io.BytesIO()
    sf.write(buffer, np.asarray(audio, dtype=np.float32).reshape(-1), sample_rate, format="WAV", subtype="PCM_16")
    return buffer.getvalue()


def _download(url: str, target: Path) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_suffix(target.suffix + ".part")
    logger.info("Downloading %s ...", url)
    with urllib.request.urlopen(url) as response, open(tmp, "wb") as f:
        while chunk := response.read(1 << 20):
            f.write(chunk)
    tmp.replace(target)


class KokoroEngine:
    id = "kokoro"
    name = "Kokoro 1.0"
    download_mb = 338

    def __init__(self) -> None:
        self.model_path = _resolve(settings.KOKORO_MODEL_PATH)
        self.voices_path = _resolve(settings.KOKORO_VOICES_PATH)
        self._model = None

    def available(self) -> Optional[str]:
        """Return None if usable, otherwise the reason why not."""
        try:
            import kokoro_onnx  # noqa: F401
        except ImportError:
            return "Python package 'kokoro-onnx' is not installed (pip install -r requirements-voices.txt)."
        if not settings.TTS_AUTO_DOWNLOAD and not (self.model_path.exists() and self.voices_path.exists()):
            return f"Model files missing in {self.model_path.parent} (run: python download_models.py)."
        return None

    def downloaded(self) -> bool:
        return self.model_path.exists() and self.voices_path.exists()

    def voices(self) -> List[Dict[str, str]]:
        names = (
            [v for v in self._model.get_voices()]
            if self._model is not None
            else KOKORO_ENGLISH_VOICES
        )
        result = []
        for name in names:
            if len(name) < 4 or name[0] not in KOKORO_ACCENTS or name[1] not in KOKORO_GENDERS:
                continue  # skip non-English voices
            accent = KOKORO_ACCENTS[name[0]][0]
            gender = KOKORO_GENDERS[name[1]]
            label = f"{name[3:].capitalize()} ({accent}, {gender})"
            result.append({"id": name, "label": label})
        return result

    def load(self) -> None:
        if self._model is not None:
            return
        from kokoro_onnx import Kokoro

        for path in (self.model_path, self.voices_path):
            if not path.exists():
                _download(KOKORO_RELEASE_URL + path.name, path)
        self._model = Kokoro(str(self.model_path), str(self.voices_path))
        logger.info("Kokoro loaded from %s", self.model_path)

    def unload(self) -> None:
        self._model = None

    @property
    def loaded(self) -> bool:
        return self._model is not None

    def synthesize(self, text: str, voice: str, speed: float) -> bytes:
        self.load()
        if voice not in self._model.get_voices() or voice[0] not in KOKORO_ACCENTS:
            voice = KOKORO_DEFAULT_VOICE
        lang = KOKORO_ACCENTS[voice[0]][1]
        audio, sample_rate = self._model.create(text, voice=voice, speed=speed, lang=lang)
        return _to_wav_bytes(audio, sample_rate)


class SupertonicEngine:
    id = "supertonic"
    name = "Supertonic 3"
    download_mb = 385

    def __init__(self) -> None:
        self.model_dir = _resolve(settings.SUPERTONIC_MODEL_DIR)
        self._tts = None
        self._styles: Dict[str, object] = {}

    def available(self) -> Optional[str]:
        try:
            import supertonic  # noqa: F401
        except ImportError:
            return "Python package 'supertonic' is not installed (pip install -r requirements-voices.txt)."
        if not settings.TTS_AUTO_DOWNLOAD and not (self.model_dir / "onnx").exists():
            return f"Model files missing in {self.model_dir} (run: python download_models.py)."
        return None

    def downloaded(self) -> bool:
        onnx = self.model_dir / "onnx"
        return onnx.is_dir() and any(onnx.glob("*.onnx")) and (self.model_dir / "voice_styles").is_dir()

    def voices(self) -> List[Dict[str, str]]:
        names = self._tts.voice_style_names if self._tts is not None else SUPERTONIC_VOICES
        result = []
        for name in sorted(names):
            gender = {"F": "Female", "M": "Male"}.get(name[:1], "Voice")
            result.append({"id": name, "label": f"{gender} {name[1:]} ({name})"})
        return result

    def load(self) -> None:
        if self._tts is not None:
            return
        from supertonic import TTS

        self._tts = TTS(
            model="supertonic-3",
            model_dir=self.model_dir,
            auto_download=settings.TTS_AUTO_DOWNLOAD,
        )
        logger.info("Supertonic 3 loaded from %s", self.model_dir)

    def unload(self) -> None:
        self._tts = None
        self._styles.clear()

    @property
    def loaded(self) -> bool:
        return self._tts is not None

    def synthesize(self, text: str, voice: str, speed: float) -> bytes:
        self.load()
        if voice not in self._tts.voice_style_names:
            voice = SUPERTONIC_DEFAULT_VOICE
        if voice not in self._styles:
            self._styles[voice] = self._tts.get_voice_style(voice)
        # Supertonic's natural default speed is 1.05
        wav, _duration = self._tts.synthesize(
            text, voice_style=self._styles[voice], lang="en", speed=1.05 * speed
        )
        return _to_wav_bytes(wav, self._tts.sample_rate)


class GroqEngine:
    """Orpheus voices from Groq: nothing to download, but the free plan allows ~100 a day."""

    id = "groq"
    name = "Groq Orpheus"
    download_mb = 0
    local = False
    VOICES = [("hannah", "Hannah (female)"), ("autumn", "Autumn (female)"), ("diana", "Diana (female)"),
              ("troy", "Troy (male)"), ("austin", "Austin (male)"), ("daniel", "Daniel (male)")]

    def __init__(self) -> None:
        self._client = None
        self._key = ""

    def available(self) -> Optional[str]:
        return None if settings.GROQ_API_KEY else "Needs a Groq API key."

    def downloaded(self) -> bool:
        return True

    def voices(self) -> List[Dict[str, str]]:
        return [{"id": vid, "label": label} for vid, label in self.VOICES]

    loaded = False

    def unload(self) -> None:
        pass

    def synthesize(self, text: str, voice: str, speed: float) -> bytes:
        if self._client is None or self._key != settings.GROQ_API_KEY:
            from groq import Groq

            self._key = settings.GROQ_API_KEY
            self._client = Groq(api_key=self._key, timeout=30, max_retries=0)
        if voice not in dict(self.VOICES):
            voice = self.VOICES[0][0]
        response = self._client.audio.speech.create(
            model=settings.GROQ_TTS_MODEL, voice=voice, input=text, response_format="wav",
        )
        return response.read()


# Static voice lists so the settings menu works before a model is loaded
KOKORO_ENGLISH_VOICES = [
    "af_heart", "af_alloy", "af_aoede", "af_bella", "af_jessica", "af_kore", "af_nicole",
    "af_nova", "af_river", "af_sarah", "af_sky", "am_adam", "am_echo", "am_eric", "am_fenrir",
    "am_liam", "am_michael", "am_onyx", "am_puck", "am_santa", "bf_alice", "bf_emma",
    "bf_isabella", "bf_lily", "bm_daniel", "bm_fable", "bm_george", "bm_lewis",
]
SUPERTONIC_VOICES = ["F1", "F2", "F3", "F4", "F5", "M1", "M2", "M3", "M4", "M5"]

ENGINES = {engine.id: engine for engine in (KokoroEngine(), SupertonicEngine(), GroqEngine())}
DEFAULT_VOICES = {"kokoro": KOKORO_DEFAULT_VOICE, "supertonic": SUPERTONIC_DEFAULT_VOICE, "groq": "hannah"}

_lock = threading.Lock()  # one synthesis at a time keeps CPU and RAM usage predictable


def list_engines() -> List[dict]:
    result = []
    for engine in ENGINES.values():
        reason = engine.available()
        result.append({
            "id": engine.id,
            "name": engine.name,
            # False on the hosted version, where the model packages are not installed
            "installed": not (reason or "").startswith("Python package"),
            "available": reason is None,
            # model files already on disk; otherwise the first sentence downloads them
            "downloaded": engine.downloaded(),
            "download_mb": engine.download_mb,
            "local": getattr(engine, "local", True),  # runs on this computer (no daily limit)
            "reason": reason or "",
            "default_voice": DEFAULT_VOICES[engine.id],
            "voices": engine.voices() if reason is None else [],
        })
    return result


def synthesize(engine_id: str, voice: str, text: str, speed: float = 1.0) -> bytes:
    engine = ENGINES.get(engine_id)
    if engine is None:
        raise ValueError(f"Unknown TTS engine '{engine_id}'")
    reason = engine.available()
    if reason:
        raise RuntimeError(reason)
    speed = min(max(speed, 0.5), 2.0)
    if not getattr(engine, "local", True):
        return engine.synthesize(text, voice, speed)  # remote: no model to load, no lock
    with _lock:
        # Free the other engine's memory before using this one
        for other in ENGINES.values():
            if other is not engine and other.loaded:
                logger.info("Unloading %s to save memory", other.name)
                other.unload()
                gc.collect()
        try:
            return engine.synthesize(text, voice, speed)
        except Exception as exc:  # noqa: BLE001
            # ONNX Runtime says "bad allocation" when memory is short while a model loads;
            # one retry after freeing memory usually gets through
            if "bad allocation" not in str(exc) and not isinstance(exc, MemoryError):
                raise
            logger.warning("%s ran out of memory while loading; retrying once", engine.name)
            engine.unload()
            gc.collect()
            return engine.synthesize(text, voice, speed)
