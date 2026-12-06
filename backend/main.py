"""FastAPI server: chat API + static frontend."""
import logging
from pathlib import Path
from typing import List, Literal

import asyncio

from fastapi import FastAPI, HTTPException, Request
from fastapi import Response
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import auth, desktop, stt_service, tts_service, updates
from .ai_service import MODES, PERSONAS, ai_ready, get_ai_service
from .config import settings
from .curriculum import get_lesson, load_curriculum, public_curriculum
from .version import __version__

MAX_AUDIO_BYTES = 4 * 1024 * 1024  # about 2 minutes of Opus audio; Vercel's request limit is 4.5 MB

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger(__name__)

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"

# Validate the curriculum at startup so mistakes in curriculum.json show up immediately
_curriculum = load_curriculum()
logger.info("Loaded %d lessons in %d stages", len(_curriculum.lessons), len(_curriculum.stages))

app = FastAPI(title="English Practice Bot", version=__version__)
app.add_middleware(auth.PasswordGate)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_methods=["*"],
    allow_headers=["*"],
)


class HistoryItem(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    history: List[HistoryItem] = Field(default_factory=list, max_length=50)
    mode: str = "free_talk"
    level: str = "intermediate"
    personality: str = "teacher"


class Edit(BaseModel):
    """One suggestion on the learner's own words: text[start:end] -> replacement."""
    start: int
    end: int
    original: str
    replacement: str
    type: str            # "grammar" | "word choice" | "spelling"
    why: str = ""


class ChatResponse(BaseModel):
    reply: str
    edits: List[Edit] = Field(default_factory=list)
    correction: str = ""
    corrected: str = ""      # learner's message with the edits applied ("" = no mistake)
    explanation: str = ""


class LoginRequest(BaseModel):
    password: str = Field(max_length=200)


class KeyRequest(BaseModel):
    key: str = Field(max_length=200)


class UpdateInstallRequest(BaseModel):
    version: str = Field(max_length=40)   # the version the page offered


class GreetingRequest(BaseModel):
    mode: str = "free_talk"
    personality: str = "teacher"


class LessonStartRequest(BaseModel):
    lesson_id: str
    personality: str = "teacher"


class LessonStartResponse(BaseModel):
    reply: str
    question: str
    step: int
    total: int


class LessonChatRequest(BaseModel):
    lesson_id: str
    step: int = Field(ge=0)
    message: str = Field(min_length=1, max_length=2000)
    history: List[HistoryItem] = Field(default_factory=list, max_length=50)
    level: str = "intermediate"
    personality: str = "teacher"


class LessonChatResponse(BaseModel):
    reply: str
    edits: List[Edit] = Field(default_factory=list)
    correction: str = ""
    corrected: str = ""
    explanation: str = ""
    answered: bool
    step: int            # index of the question the learner should answer next
    total: int
    question: str = ""   # next question from the program ("" if the bot re-asked or the lesson ended)
    finished: bool = False
    closing: str = ""
    summary: str = ""


class TtsRequest(BaseModel):
    engine: str
    voice: str = ""
    text: str = Field(min_length=1, max_length=1500)
    speed: float = Field(default=1.0, ge=0.5, le=2.0)


PERSONA_NAMES = {"teacher": "Emma", "friend": "Jake", "interviewer": "Sarah"}


def _lesson_or_404(lesson_id: str):
    lesson = get_lesson(lesson_id)
    if lesson is None:
        raise HTTPException(status_code=404, detail=f"Unknown lesson '{lesson_id}'")
    return lesson


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/options")
def options():
    return {
        "modes": list(MODES),
        "personalities": list(PERSONAS),
        "stt": stt_service.available() is None,
        "gate": auth.gate_enabled(),
        "desktop": settings.DESKTOP,
        "ai": ai_ready(),
        "version": __version__,
    }


@app.post("/api/key")
async def save_key(req: KeyRequest):
    """Desktop app only: save the learner's Groq key (the hosted version sets it in its env)."""
    if not settings.DESKTOP:
        raise HTTPException(status_code=404, detail="Not found")
    try:
        await run_in_threadpool(desktop.save_groq_key, req.key)
    except desktop.KeyRejected as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        logger.exception("Saving the key failed")
        raise HTTPException(status_code=502, detail=f"Couldn't reach Groq to check the key: {exc}") from exc
    return {"ok": True}


@app.get("/api/update")
async def update_check(force: bool = False):
    """Desktop app only: is a newer version on GitHub? force=true skips the 6-hour cache."""
    if not settings.DESKTOP:
        raise HTTPException(status_code=404, detail="Not found")
    return await run_in_threadpool(updates.check, force)


@app.post("/api/update/install")
async def update_install(req: UpdateInstallRequest):
    """
    Desktop app only: download the new installer, start it and close the app.
    The JSON body also keeps other web pages from starting this (they can't send JSON here).
    """
    if not settings.DESKTOP:
        raise HTTPException(status_code=404, detail="Not found")
    try:
        await run_in_threadpool(updates.download_and_run, req.version)
    except updates.UpdateFailed as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        logger.exception("Installing the update failed")
        raise HTTPException(status_code=502, detail="Couldn't install the update. Try again later.") from exc
    return {"ok": True}


@app.post("/api/login")
async def login(req: LoginRequest, request: Request):
    if not auth.gate_enabled():
        return {"ok": True}
    if not auth.password_ok(req.password):
        await asyncio.sleep(0.8)  # slows down guessing
        raise HTTPException(status_code=401, detail="That password didn't work.")
    response = JSONResponse({"ok": True})
    response.set_cookie(
        auth.COOKIE_NAME,
        auth.make_token(),
        max_age=settings.SESSION_DAYS * 86400,
        httponly=True,
        samesite="lax",
        secure=request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https",
        path="/",
    )
    return response


@app.post("/api/logout")
def logout():
    response = JSONResponse({"ok": True})
    response.delete_cookie(auth.COOKIE_NAME, path="/")
    return response


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    return Response(status_code=204)  # no icon yet; keeps browsers from logging a 404


@app.get("/download", include_in_schema=False)
def download_page():
    return FileResponse(FRONTEND_DIR / "download.html", headers={"Cache-Control": "no-store"})


@app.get("/login", include_in_schema=False)
def login_page():
    return FileResponse(FRONTEND_DIR / "login.html", headers={"Cache-Control": "no-store"})


@app.post("/api/stt")
async def speech_to_text(request: Request):
    """Body: the recorded audio file (Content-Type audio/webm, audio/mp4, ...)."""
    audio = await request.body()
    if len(audio) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="That answer was too long to send. Try a shorter one.")
    try:
        text = await run_in_threadpool(stt_service.transcribe, audio, request.headers.get("content-type", ""))
    except stt_service.SttUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        logger.exception("Speech-to-text failed")
        raise HTTPException(status_code=502, detail=f"Speech recognition error: {exc}") from exc
    return {"text": text}


@app.post("/api/greeting")
def greeting(req: GreetingRequest):
    return {"reply": get_ai_service().greeting(req.personality, req.mode)}


@app.get("/api/tts/voices")
def tts_voices():
    return {"engines": tts_service.list_engines()}


@app.post("/api/tts")
async def tts(req: TtsRequest):
    try:
        audio = await run_in_threadpool(tts_service.synthesize, req.engine, req.voice, req.text.strip(), req.speed)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        if getattr(exc, "status_code", None) == 429:  # Groq's free daily voices are used up
            raise HTTPException(status_code=429, detail="Today's free Groq voices are used up.") from exc
        logger.exception("TTS failed")
        raise HTTPException(status_code=500, detail=f"TTS error: {exc}") from exc
    return Response(content=audio, media_type="audio/wav", headers={"Cache-Control": "no-store"})


@app.get("/api/curriculum")
def curriculum():
    return public_curriculum()


@app.post("/api/lesson/start", response_model=LessonStartResponse)
def lesson_start(req: LessonStartRequest):
    lesson = _lesson_or_404(req.lesson_id)
    name = PERSONA_NAMES.get(req.personality, "Emma")
    reply = f"Hi, I'm {name}! Today's lesson is \"{lesson.title}\". {lesson.intro} Let's start."
    return LessonStartResponse(
        reply=reply, question=lesson.questions[0].text, step=0, total=len(lesson.questions)
    )


@app.post("/api/lesson/chat", response_model=LessonChatResponse)
async def lesson_chat(req: LessonChatRequest):
    lesson = _lesson_or_404(req.lesson_id)
    total = len(lesson.questions)
    if req.step >= total:
        raise HTTPException(status_code=400, detail="This lesson is already finished.")
    try:
        result = await run_in_threadpool(
            get_ai_service().generate_lesson_turn,
            lesson,
            req.step,
            req.message.strip(),
            [h.model_dump() for h in req.history],
            req.level,
            req.personality,
        )
    except Exception as exc:  # noqa: BLE001
        logger.exception("AI request failed")
        raise HTTPException(status_code=502, detail=f"AI provider error: {exc}") from exc

    answered = bool(result["answered"])
    next_step = req.step + 1 if answered else req.step
    finished = next_step >= total
    return LessonChatResponse(
        reply=result["reply"],
        edits=result["edits"],
        correction=result["correction"],
        corrected=result["corrected"],
        explanation=result["explanation"],
        answered=answered,
        step=next_step,
        total=total,
        question="" if (finished or not answered) else lesson.questions[next_step].text,
        finished=finished,
        closing=(
            f'That was the last question. Well done, you have completed the lesson "{lesson.title}"!'
            if finished else ""
        ),
        summary=result["summary"] if finished else "",
    )


@app.post("/api/chat", response_model=ChatResponse)
async def chat(req: ChatRequest):
    try:
        service = get_ai_service()
        result = await run_in_threadpool(
            service.generate_reply,
            req.message.strip(),
            [h.model_dump() for h in req.history],
            req.mode,
            req.level,
            req.personality,
        )
    except Exception as exc:  # noqa: BLE001 - surface provider errors to the UI
        logger.exception("AI request failed")
        raise HTTPException(status_code=502, detail=f"AI provider error: {exc}") from exc
    return ChatResponse(**result)


# Serve the frontend (must be mounted last so /api routes take priority)
app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
