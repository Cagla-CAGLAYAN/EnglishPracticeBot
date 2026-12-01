"""
Learning program (curriculum): stages -> lessons -> questions.

Lessons live in curriculum.json so new topics can be added without touching code.
"""
import json
from functools import lru_cache
from pathlib import Path
from typing import Dict, List, Optional

from pydantic import BaseModel, Field

CURRICULUM_FILE = Path(__file__).resolve().parent / "curriculum.json"

LEVEL_LABELS = {
    "beginner": "Beginner (A1-A2)",
    "elementary": "Elementary (A2-B1)",
    "intermediate": "Intermediate (B1-B2)",
    "upper-intermediate": "Upper-intermediate (B2-C1)",
}


class VocabItem(BaseModel):
    word: str
    meaning: str
    example: str = ""


class Question(BaseModel):
    text: str
    answer: Optional[str] = None  # set for comprehension questions with a correct answer


class Lesson(BaseModel):
    id: str
    stage: int
    level: str
    category: str
    title: str
    description: str
    objectives: List[str]
    intro: str
    notes: str
    vocabulary: List[VocabItem]
    questions: List[Question] = Field(min_length=1)


class Stage(BaseModel):
    id: int
    title: str
    level: str
    description: str


class Curriculum(BaseModel):
    stages: List[Stage]
    lessons: List[Lesson]


@lru_cache(maxsize=1)
def load_curriculum() -> Curriculum:
    data = json.loads(CURRICULUM_FILE.read_text(encoding="utf-8"))
    curriculum = Curriculum.model_validate(data)
    ids = [lesson.id for lesson in curriculum.lessons]
    if len(ids) != len(set(ids)):
        raise ValueError("Duplicate lesson ids in curriculum.json")
    return curriculum


def lessons_by_id() -> Dict[str, Lesson]:
    return {lesson.id: lesson for lesson in load_curriculum().lessons}


def get_lesson(lesson_id: str) -> Optional[Lesson]:
    return lessons_by_id().get(lesson_id)


def public_curriculum() -> dict:
    """Curriculum for the frontend (expected answers are kept on the server)."""
    curriculum = load_curriculum()
    return {
        "stages": [s.model_dump() for s in curriculum.stages],
        "levels": LEVEL_LABELS,
        "lessons": [
            {
                **lesson.model_dump(exclude={"questions"}),
                "question_count": len(lesson.questions),
            }
            for lesson in curriculum.lessons
        ],
    }
