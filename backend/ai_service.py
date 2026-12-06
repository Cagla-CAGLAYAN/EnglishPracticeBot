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

FEEDBACK_RULES = """
FEEDBACK ON THE LEARNER'S ENGLISH ("edits") - work like a careful proofreader, not a rewriter:
- Never rewrite the learner's message and never invent a new sentence. Point at the exact
  words that are wrong and give the smallest fix, so the learner sees their OWN sentence
  with marks on it.
- Each edit is an object:
  "from": words copied EXACTLY from the learner's message (1 to 4 words, same spelling),
  "to":   what those words should be instead ("" to delete them),
  "type": "grammar"     -> tense, agreement, articles, prepositions, word order, missing words
          "word choice" -> a wrong word, or one a native speaker would not use here
          "spelling"    -> a misspelled word (typed messages only)
  "why":  one short sentence a learner understands, e.g. "Use the past tense for yesterday."
- To add a missing word, include a neighbouring word in "from":
  {"from": "want see", "to": "want to see"}.
- Ignore punctuation and capital letters completely: the text comes from speech recognition.
- Do not "improve" English that is already correct and natural. If there is no real
  mistake, "edits" is an empty list [].
- At most 4 edits, the most important first. Edits must not overlap.
"""

RESPONSE_FORMAT = """
RULES:
- Always reply in English, even if the learner uses another language. If they use
  another language, help them say it in English.
- Your reply will be read aloud, so keep it short and conversational: 1-3 sentences,
  no lists, no markdown, no emojis.
- Always end your reply with a question or prompt that keeps the conversation going.
""" + FEEDBACK_RULES + """
Respond ONLY with a JSON object of this exact shape:
{"reply": "<what you say to the learner>",
 "edits": [{"from": "<exact words>", "to": "<fix>", "type": "grammar", "why": "<short reason>"}]}

"reply" is your natural conversational answer to what the learner said (react to the
content, then ask a follow-up question). Never put corrections in "reply".

Example - learner says: "yesterday i go to park with my dog"
{"reply": "That sounds lovely! What's your dog's name, and does he like the park?",
 "edits": [
  {"from": "go", "to": "went", "type": "grammar", "why": "Use the past tense for something that happened yesterday."},
  {"from": "to park", "to": "to the park", "type": "grammar", "why": "Say 'the park' when you mean one particular park."}
 ]}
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


EDIT_TYPES = {"grammar": "grammar", "word choice": "word choice", "word-choice": "word choice",
              "vocabulary": "word choice", "spelling": "spelling"}
MAX_EDITS = 6


def _words_pattern(words: str) -> Optional["re.Pattern"]:
    parts = [re.escape(w) for w in re.findall(r"[\w']+", words)]
    if not parts:
        return None
    # whole words only; any punctuation or spacing between them
    return re.compile(r"(?<![\w'])" + r"[\s,.;:!?\"-]+".join(parts) + r"(?![\w'])", re.IGNORECASE)


def locate_edits(raw_edits, learner_text: str) -> List[Dict[str, object]]:
    """
    Anchor the model's edits to the learner's own words.

    Each kept edit gets the character span of the words it changes, so the UI can
    underline them in place. Edits whose "from" isn't in the learner's text, that
    overlap another edit, or that only change punctuation or capitals are dropped.
    """
    if not isinstance(raw_edits, list):
        return []
    taken: List[tuple] = []
    result = []
    for item in raw_edits:
        if not isinstance(item, dict):
            continue
        original = _clean(str(item.get("from") or ""))
        replacement = _clean(str(item.get("to") or ""))
        if not original or _normalise(original) == _normalise(replacement):
            continue
        pattern = _words_pattern(original)
        if pattern is None:
            continue
        span = None
        for match in pattern.finditer(learner_text):
            if all(match.end() <= s or match.start() >= e for s, e in taken):
                span = (match.start(), match.end())
                break
        if span is None:
            continue
        taken.append(span)
        kind = EDIT_TYPES.get(_clean(str(item.get("type") or "")).lower(), "grammar")
        result.append({
            "start": span[0],
            "end": span[1],
            "original": learner_text[span[0]:span[1]],
            # the span covers words only, so a trailing full stop in "to" would double up
            "replacement": replacement.rstrip(" .,;:!"),
            "type": kind,
            "why": _clean(str(item.get("why") or "")),
        })
        if len(result) >= MAX_EDITS:
            break
    return sorted(result, key=lambda e: e["start"])


def apply_edits(text: str, edits: List[Dict[str, object]]) -> str:
    out, cursor = [], 0
    for e in edits:
        out.append(text[cursor:e["start"]])
        out.append(str(e["replacement"]))
        cursor = int(e["end"])
    out.append(text[cursor:])
    return re.sub(r"\s{2,}", " ", "".join(out)).strip()


def extract_correction(data: dict, learner_text: str) -> Dict[str, object]:
    """
    Return the feedback on the learner's English from the model's JSON:
    "edits" (anchored to the learner's words), "corrected" (their message with the edits
    applied), "explanation" (the reasons) and "correction" (all of it as plain text).
    Older answers that only give a rewritten "corrected" sentence are still accepted.
    """
    empty = {"edits": [], "corrected": "", "explanation": "", "correction": ""}
    if "edits" in data:
        edits = locate_edits(data.get("edits"), learner_text)
        if not edits:
            return empty
        corrected = apply_edits(learner_text, edits)
        explanation = " ".join(str(e["why"]) for e in edits if e["why"])
        plain = "; ".join(f'{e["original"]} -> {e["replacement"] or "(remove)"}' for e in edits)
        return {"edits": edits, "corrected": corrected, "explanation": explanation,
                "correction": f"{plain}. {explanation}".strip()}

    corrected = _clean(str(data.get("corrected") or ""))
    explanation = _clean(str(data.get("explanation") or ""))
    legacy = _clean(str(data.get("correction") or ""))
    if not corrected and not explanation and legacy:
        return {**empty, "correction": legacy}
    if not corrected and not explanation:
        return empty
    if corrected and _normalise(corrected) == _normalise(learner_text):
        return empty
    return {"edits": [], "corrected": corrected, "explanation": explanation,
            "correction": " ".join(part for part in (corrected, explanation) if part)}


def parse_model_output(raw: str, learner_text: str = "") -> Dict[str, str]:
    """Extract reply/correction from the model output, tolerating non-JSON answers."""
    data = parse_json_object(raw)
    if data is None:
        # Fallback: treat the whole output as the spoken reply
        return {"reply": _clean(raw) or "Sorry, could you say that again?",
                "edits": [], "correction": "", "corrected": "", "explanation": ""}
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
- "edits" are ONLY about the learner's English (grammar, vocabulary), never about facts:
  a wrong answer to a fact question is handled in "reply", not here. Check the learner's
  words carefully: verb tenses, subject-verb agreement ("it have" -> "it has"), missing
  words ("I want see" -> "I want to see"), articles, prepositions, wrong words.
""" + FEEDBACK_RULES

LESSON_FORMAT = """
Respond ONLY with a JSON object of this exact shape:
{"edits": [{"from": "<exact words>", "to": "<fix>", "type": "grammar", "why": "<short reason>"}],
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

    def _reasoning_options(self) -> Dict[str, object]:
        """Reasoning models think before answering: keep that short and out of the reply."""
        if self.model.startswith("openai/gpt-oss"):
            return {"reasoning_effort": settings.GROQ_REASONING_EFFORT, "include_reasoning": False}
        if self.model.startswith("qwen/qwen3"):
            return {"reasoning_effort": "none"}
        return {}

    def _complete(self, messages: List[Dict[str, str]]) -> str:
        if self.provider == "groq":
            response = self.client.chat.completions.create(
                model=self.model,
                messages=messages,
                temperature=settings.TEMPERATURE,
                max_completion_tokens=settings.MAX_TOKENS,
                response_format={"type": "json_object"},
                **self._reasoning_options(),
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


def reset_ai_service() -> None:
    """Forget the client, so the next request uses the current provider and key."""
    global _service
    _service = None


def ai_ready() -> bool:
    return settings.AI_PROVIDER.lower().strip() == "ollama" or bool(settings.GROQ_API_KEY)
