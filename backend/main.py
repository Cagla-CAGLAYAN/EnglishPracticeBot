"""FastAPI server: chat API + static frontend."""
import logging
from pathlib import Path
from typing import List, Literal

from fastapi import FastAPI, HTTPException
from fastapi import Response
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .ai_service import MODES, PERSONAS, get_ai_service
from .config import settings
from .curriculum import get_lesson, load_curriculum, public_curriculum
from . import tts_service

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger(__name__)

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"

# Validate the curriculum at startup so mistakes in curriculum.json show up immediately
_curriculum = load_curriculum()
logger.info("Loaded %d lessons in %d stages", len(_curriculum.lessons), len(_curriculum.stages))

app = FastAPI(title="English Practice Bot", version="1.0.0")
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


class ChatResponse(BaseModel):
    reply: str
    correction: str = ""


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
    correction: str = ""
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
    return {"status": "ok", "provider": settings.AI_PROVIDER}


@app.get("/api/options")
def options():
    return {"modes": list(MODES), "personalities": list(PERSONAS)}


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
        correction=result["correction"],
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
