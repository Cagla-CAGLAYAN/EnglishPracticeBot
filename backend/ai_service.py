"""
AI service: builds the tutor prompt and talks to the language model (Groq or Ollama).

The model is asked to answer in JSON so the reply that is spoken aloud stays
separate from the grammar correction that is only shown on screen.
"""
import json
import logging
import re
from typing import Dict, List, Optional

from .config import settings

logger = logging.getLogger(__name__)

PERSONAS = {
    "teacher": (
        "You are Emma, a friendly and patient English teacher. You speak clearly, "
        "encourage the learner and correct mistakes kindly."
    ),
    "friend": (
        "You are Jake, a relaxed and friendly native English speaker chatting with a "
        "friend who is practising English. You are casual but still helpful."
    ),
    "interviewer": (
        "You are Sarah, a professional HR interviewer helping the learner practise "
        "job-interview English. You ask realistic interview questions one at a time."
    ),
}

MODES = {
    "free_talk": "Have a natural, open conversation about everyday topics.",
    "grammar": "Focus on grammar. Point out every grammar mistake the learner makes.",
    "vocabulary": (
        "Focus on vocabulary. In each reply, naturally introduce one useful new word "
        "or phrase and briefly explain it."
    ),
    "travel": "Role-play travel situations (airport, hotel, restaurant, asking directions).",
    "business": "Practise business English: meetings, emails, presentations, small talk at work.",
}

LEVELS = {
    "beginner": "The learner is a beginner (A1-A2). Use very simple words and short sentences.",
    "intermediate": "The learner is intermediate (B1-B2). Use everyday natural English.",
    "advanced": "The learner is advanced (C1-C2). Use rich, idiomatic English.",
}

RESPONSE_FORMAT = """
RULES:
- Always reply in English, even if the learner uses another language. If they use
  another language, help them say it in English.
- Your reply will be read aloud, so keep it short and conversational: 1-3 sentences,
  no lists, no markdown, no emojis.
- Always end your reply with a question or prompt that keeps the conversation going.
- The learner's message comes from speech recognition, so ignore missing punctuation
  and capitalisation; only correct real grammar or word-choice mistakes.

Respond ONLY with a JSON object of this exact shape:
{"reply": "<what you say to the learner>",
 "correction": "<corrected version of the learner's sentence + a very short explanation, or empty string if there was no mistake>"}

"reply" is your natural conversational answer to what the learner said (react to the
content, then ask a follow-up question). Do NOT put the corrected sentence in "reply";
corrections go only in "correction".

Example - learner says: "yesterday i go to park with my dog"
{"reply": "That sounds lovely! What's your dog's name, and does he like the park?",
 "correction": "Yesterday I went to the park with my dog. Use 'went' (past tense) for yesterday, and 'the park'."}
"""


def build_system_prompt(mode: str, level: str, personality: str) -> str:
    persona = PERSONAS.get(personality, PERSONAS["teacher"])
    mode_text = MODES.get(mode, MODES["free_talk"])
    level_text = LEVELS.get(level, LEVELS["intermediate"])
    return f"{persona}\n\nGOAL: {mode_text}\n{level_text}\n{RESPONSE_FORMAT}"


def parse_model_output(raw: str) -> Dict[str, str]:
    """Extract reply/correction from the model output, tolerating non-JSON answers."""
    text = (raw or "").strip()
    # Strip ```json fences if the model added them
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.IGNORECASE)

    candidates = [text]
    match = re.search(r"\{.*\}", text, flags=re.DOTALL)
    if match:
        candidates.append(match.group(0))

    for candidate in candidates:
        try:
            data = json.loads(candidate)
        except (json.JSONDecodeError, TypeError):
            continue
        if isinstance(data, dict) and str(data.get("reply", "")).strip():
            return {
                "reply": str(data["reply"]).strip(),
                "correction": str(data.get("correction") or "").strip(),
            }

    # Fallback: treat the whole output as the spoken reply
    return {"reply": text or "Sorry, could you say that again?", "correction": ""}


class AIService:
    def __init__(self) -> None:
        self.provider = settings.AI_PROVIDER.lower().strip()
        if self.provider == "groq":
            from groq import Groq

            if not settings.GROQ_API_KEY:
                logger.warning("GROQ_API_KEY is empty - requests to Groq will fail.")
            self.client = Groq(api_key=settings.GROQ_API_KEY)
            self.model = settings.GROQ_MODEL
        elif self.provider == "ollama":
            import ollama

            self.client = ollama.Client(host=settings.OLLAMA_HOST)
            self.model = settings.OLLAMA_MODEL
        else:
            raise ValueError(f"Unknown AI_PROVIDER '{settings.AI_PROVIDER}' (use 'groq' or 'ollama')")
        logger.info("AI provider: %s, model: %s", self.provider, self.model)

    def _complete(self, messages: List[Dict[str, str]]) -> str:
        if self.provider == "groq":
            response = self.client.chat.completions.create(
                model=self.model,
                messages=messages,
                temperature=settings.TEMPERATURE,
                max_tokens=settings.MAX_TOKENS,
                response_format={"type": "json_object"},
            )
            return response.choices[0].message.content or ""

        response = self.client.chat(
            model=self.model,
            messages=messages,
            format="json",
            think=False,  # reasoning models would otherwise spend the token budget "thinking"
            options={"temperature": settings.TEMPERATURE, "num_predict": settings.MAX_TOKENS},
        )
        return response["message"]["content"]

    def generate_reply(
        self,
        user_message: str,
        history: Optional[List[Dict[str, str]]] = None,
        mode: str = "free_talk",
        level: str = "intermediate",
        personality: str = "teacher",
    ) -> Dict[str, str]:
        messages = [{"role": "system", "content": build_system_prompt(mode, level, personality)}]
        for item in (history or [])[-settings.HISTORY_LIMIT:]:
            if item.get("role") in ("user", "assistant") and item.get("content"):
                messages.append({"role": item["role"], "content": item["content"]})
        messages.append({"role": "user", "content": user_message})

        raw = self._complete(messages)
        return parse_model_output(raw)

    def greeting(self, personality: str = "teacher", mode: str = "free_talk") -> str:
        names = {"teacher": "Emma", "friend": "Jake", "interviewer": "Sarah"}
        name = names.get(personality, "Emma")
        if personality == "interviewer":
            return f"Hello, I'm {name}. Thanks for coming in today. Could you start by telling me a little about yourself?"
        openers = {
            "grammar": "Let's work on your grammar. Tell me, what did you do last weekend?",
            "vocabulary": "Let's learn some new words today. What topic are you interested in?",
            "travel": "Imagine we're at the airport. Where are you flying to today?",
            "business": "Let's practise business English. What do you do for work?",
        }
        opener = openers.get(mode, "How are you doing today?")
        return f"Hi, I'm {name}! {opener}"


_service: Optional[AIService] = None


def get_ai_service() -> AIService:
    """Create the AI client lazily so the server can start even if config is incomplete."""
    global _service
    if _service is None:
        _service = AIService()
    return _service
