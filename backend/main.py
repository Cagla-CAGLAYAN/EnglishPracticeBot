"""FastAPI server: chat API + static frontend."""
import logging
from pathlib import Path
from typing import List, Literal

from fastapi import FastAPI, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .ai_service import MODES, PERSONAS, get_ai_service
from .config import settings

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger(__name__)

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"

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


@app.get("/api/health")
def health():
    return {"status": "ok", "provider": settings.AI_PROVIDER}


@app.get("/api/options")
def options():
    return {"modes": list(MODES), "personalities": list(PERSONAS)}


@app.post("/api/greeting")
def greeting(req: GreetingRequest):
    return {"reply": get_ai_service().greeting(req.personality, req.mode)}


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
