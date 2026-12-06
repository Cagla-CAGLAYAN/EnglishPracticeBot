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
 "corrected": "<the learner's whole message rewritten in correct English, or empty string if there was no mistake>",
 "explanation": "<one very short sentence saying what was wrong, or empty string>"}

"reply" is your natural conversational answer to what the learner said (react to the
content, then ask a follow-up question). Do NOT put the corrected sentence in "reply";
corrections go only in "corrected" and "explanation". In "corrected", change as few
words as possible so the learner can see exactly what changed.

Example - learner says: "yesterday i go to park with my dog"
{"reply": "That sounds lovely! What's your dog's name, and does he like the park?",
 "corrected": "Yesterday I went to the park with my dog.",
 "explanation": "Use 'went' (past tense) for yesterday, and say 'the park'."}
"""


def build_system_prompt(mode: str, level: str, personality: str) -> str:
    persona = PERSONAS.get(personality, PERSONAS["teacher"])
    mode_text = MODES.get(mode, MODES["free_talk"])
    level_text = LEVELS.get(level, LEVELS["intermediate"])
    return f"{persona}\n\nGOAL: {mode_text}\n{level_text}\n{RESPONSE_FORMAT}"


def _clean(text: str) -> str:
    return (text or "").strip()


def parse_json_object(raw: str) -> Optional[dict]:
    """Return the JSON object in the model output, or None if there isn't a usable one."""
    text = _clean(raw)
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
        if isinstance(data, dict) and _clean(str(data.get("reply") or "")):
            return data
    return None


def _normalise(text: str) -> str:
    return re.sub(r"[^a-z0-9']+", " ", (text or "").lower()).strip()


def extract_correction(data: dict, learner_text: str) -> Dict[str, str]:
    """
    Return {"corrected", "explanation", "correction"} from the model's JSON.

    "corrected" is the learner's message in correct English (the UI marks the changed
    words), "explanation" says why, and "correction" joins both for plain display.
    A "correction" that only changes punctuation or capitals is dropped, because the
    learner's text comes from speech recognition.
    """
    corrected = _clean(str(data.get("corrected") or ""))
    explanation = _clean(str(data.get("explanation") or ""))
    legacy = _clean(str(data.get("correction") or ""))
    if not corrected and not explanation and legacy:
        return {"corrected": "", "explanation": "", "correction": legacy}
    if corrected and _normalise(corrected) == _normalise(learner_text):
        return {"corrected": "", "explanation": "", "correction": ""}
    if not corrected and not explanation:
        return {"corrected": "", "explanation": "", "correction": ""}
    return {
        "corrected": corrected,
        "explanation": explanation,
        "correction": " ".join(part for part in (corrected, explanation) if part),
    }


def parse_model_output(raw: str, learner_text: str = "") -> Dict[str, str]:
    """Extract reply/correction from the model output, tolerating non-JSON answers."""
    data = parse_json_object(raw)
    if data is None:
        # Fallback: treat the whole output as the spoken reply
        return {"reply": _clean(raw) or "Sorry, could you say that again?",
                "correction": "", "corrected": "", "explanation": ""}
    return {"reply": _clean(str(data["reply"])), **extract_correction(data, learner_text)}


# Split after . ! ? (optionally followed by a closing quote)
_SENTENCE_SPLIT = re.compile(r"(?<=[.!?])\s+|(?<=[.!?][\"'”])\s+")


def strip_trailing_questions(text: str) -> str:
    """Remove questions at the end of a reply (the program adds its own next question)."""
    sentences = _SENTENCE_SPLIT.split(_clean(text))
    while len(sentences) > 1 and sentences[-1].endswith("?"):
        sentences.pop()
    return " ".join(sentences)


def _as_bool(value, default: bool = True) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        return value.strip().lower() in ("true", "yes", "1")
    if value is None:
        return default
    return bool(value)


# ---------------------------------------------------------------------------
# Lesson (curriculum) mode
# ---------------------------------------------------------------------------

LESSON_RULES = """
HOW THE LESSON WORKS:
The lesson follows a fixed list of questions. The learner has just responded to the
CURRENT QUESTION. Your job is to react to that response only. The application will
add the next question from the program automatically, so never ask a new question yourself
when the learner has answered.

First decide "answered":
- true  -> the learner made a genuine attempt to answer the current question
           (short or imperfect answers count; a wrong answer to a fact question also counts).
- false -> the learner did not answer it: they asked you something, said they don't
           understand or don't know, asked you to repeat, or said something unrelated.

If answered is true, "reply" must:
- react warmly and specifically to what they said (1-2 short sentences);
- for a fact question with an EXPECTED ANSWER: say clearly whether they were right,
  and if not, give the correct answer;
- where it fits naturally, add ONE interesting fact copied from the LESSON NOTES (as a
  statement, not as a "Did you know...?" question), or praise the use of a key vocabulary word;
- NOT contain any question.

If answered is false, "reply" must:
- help them: answer their question briefly using the lesson notes, explain a difficult
  word, or give the start of a possible answer as an example;
- then ask the CURRENT QUESTION again, in simpler words.

General rules:
- Always write in English. Keep "reply" short (max 3 sentences) because it is read aloud:
  no lists, no markdown, no emojis.
- Only state facts that are in the lesson notes or are common knowledge; never invent facts.
- The learner's text comes from speech recognition, so ignore punctuation and capitalisation;
  only correct real grammar or word-choice mistakes.
- "corrected" and "explanation" are ONLY about the learner's English (grammar, vocabulary),
  never about facts: a wrong answer to a fact question is handled in "reply", not here.
  Check the learner's words carefully for grammar and word-choice mistakes
  (verb tenses, subject-verb agreement like "it have" -> "it has", missing words like
  "I want see" -> "I want to see", articles, prepositions). In "corrected", rewrite the
  learner's whole message with as few changes as possible; in "explanation", say in one
  short sentence what was wrong. Use empty strings only if their English was really correct.
"""

LESSON_FORMAT = """
Respond ONLY with a JSON object of this exact shape:
{"corrected": "<the learner's message in correct English, or empty string>",
 "explanation": "<one short sentence on what was wrong, or empty string>",
 "answered": true or false,
 "reply": "<your spoken reaction>"%s}
"""

FINAL_SUMMARY_FIELD = (
    ',\n "summary": "<if answered is true: 2-3 sentences of personal feedback on the learner\'s '
    'English during the whole lesson, speaking directly to them with \\"you\\": one thing they did '
    'well and one grammar or vocabulary point to practise next. Otherwise empty string.>"'
)


def build_lesson_prompt(lesson, step: int, level: str, personality: str) -> str:
    persona = PERSONAS.get(personality, PERSONAS["teacher"])
    if personality == "interviewer" and lesson.id != "job-interview":
        persona = PERSONAS["teacher"]
    question = lesson.questions[step]
    total = len(lesson.questions)
    vocab = "\n".join(f"- {v.word}: {v.meaning}" for v in lesson.vocabulary)
    objectives = "\n".join(f"- {o}" for o in lesson.objectives)
    expected = f'\nEXPECTED ANSWER: "{question.answer}"' if question.answer else ""
    is_last = step == total - 1
    return (
        f"{persona}\nYou are teaching a structured English conversation lesson.\n\n"
        f"LESSON: {lesson.title} (topic: {lesson.category}, lesson level: {lesson.level})\n"
        f"{LEVELS.get(level, LEVELS['intermediate'])}\n\n"
        f"OBJECTIVES:\n{objectives}\n\n"
        f"KEY VOCABULARY:\n{vocab}\n\n"
        f"LESSON NOTES:\n{lesson.notes}\n\n"
        f'CURRENT QUESTION (#{step + 1} of {total}): "{question.text}"{expected}\n'
        + ("This is the LAST question of the lesson.\n" if is_last else "")
        + LESSON_RULES
        + LESSON_FORMAT % (FINAL_SUMMARY_FIELD if is_last else "")
    )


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
        system_prompt = build_system_prompt(mode, level, personality)
        raw = self._complete(self._build_messages(system_prompt, history, user_message))
        return parse_model_output(raw, user_message)

    def generate_lesson_turn(
        self,
        lesson,
        step: int,
        user_message: str,
        history: Optional[List[Dict[str, str]]] = None,
        level: str = "intermediate",
        personality: str = "teacher",
    ) -> Dict[str, object]:
        """React to the learner's answer to question `step` of `lesson`."""
        system_prompt = build_lesson_prompt(lesson, step, level, personality)
        raw = self._complete(self._build_messages(system_prompt, history, user_message))
        data = parse_json_object(raw)
        if data is None:
            # Model ignored the format: keep the lesson moving with its text as the reaction.
            return {"answered": True, "reply": _clean(raw) or "Thank you!", "correction": "",
                    "corrected": "", "explanation": "", "summary": ""}
        answered = _as_bool(data.get("answered"), default=True)
        reply = _clean(str(data["reply"]))
        if answered:
            reply = strip_trailing_questions(reply)
        return {
            "answered": answered,
            "reply": reply,
            **extract_correction(data, user_message),
            "summary": _clean(str(data.get("summary") or "")),
        }

    @staticmethod
    def _build_messages(system_prompt: str, history, user_message: str) -> List[Dict[str, str]]:
        messages = [{"role": "system", "content": system_prompt}]
        for item in (history or [])[-settings.HISTORY_LIMIT:]:
            if item.get("role") in ("user", "assistant") and item.get("content"):
                messages.append({"role": item["role"], "content": item["content"]})
        messages.append({"role": "user", "content": user_message})
        return messages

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
