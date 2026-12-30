"""What the person writes: watchlist, signposts, forecasts and analyses."""

import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, date, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException
from pydantic import AwareDatetime, BaseModel, Field, StringConstraints, model_validator

from app import notes
from app.routes.deps import Db, KnownCountry, known_country

router = APIRouter(prefix="/api")


def now() -> datetime:
    return datetime.now(UTC)


@router.get("/watch")
def watched(conn: Db) -> list[str]:
    return notes.watched(conn)


@router.put("/watch/{iso3}")
def watch(iso3: KnownCountry, conn: Db) -> list[str]:
    notes.watch(conn, iso3, now())
    return notes.watched(conn)


@router.delete("/watch/{iso3}")
def unwatch(iso3: KnownCountry, conn: Db) -> list[str]:
    notes.unwatch(conn, iso3)
    return notes.watched(conn)


class NewSignpost(BaseModel):
    iso3: str
    metric: Literal["score", "conflicts", "unusual"]
    threshold: float | None = Field(None, ge=1, le=1_000_000)

    @model_validator(mode="after")
    def fits(self) -> "NewSignpost":
        if (self.metric == "unusual") != (self.threshold is None):
            raise ValueError("score and conflicts need a threshold, unusual has none")
        if self.metric == "score" and self.threshold > 100:
            raise ValueError("a score is at most 100")
        return self


@router.get("/signposts")
def signposts(conn: Db) -> list[dict]:
    return notes.signposts(conn)


@router.post("/signposts", status_code=201)
def add_signpost(rule: NewSignpost, conn: Db) -> list[dict]:
    known_country(rule.iso3)
    notes.add_signpost(conn, rule.iso3, rule.metric, rule.threshold, now())
    notes.check_signposts(conn, now())
    return notes.signposts(conn)


@router.post("/signposts/seen")
def signposts_seen(conn: Db) -> list[dict]:
    notes.mark_seen(conn, now())
    return notes.signposts(conn)


@router.delete("/signposts/{id}")
def remove_signpost(id: int, conn: Db) -> list[dict]:
    if not notes.remove(conn, "signposts", id):
        raise HTTPException(404, "no such signpost")
    return notes.signposts(conn)


Text = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
Chance = Annotated[int, Field(ge=1, le=99)]  # nothing is certain, and 0 or 100 cannot be scored fairly


class NewForecast(BaseModel):
    question: Title
    iso3: str | None = None
    due: date
    chance: Chance
    reason: Text = ""


class Estimate(BaseModel):
    chance: Chance
    reason: Text = ""


class Answer(BaseModel):
    happened: bool
    known_at: AwareDatetime | None = None  # absent means now


@contextmanager
def as_http() -> Iterator[None]:
    """Turn what the notes functions raise into 404 and 409."""
    try:
        yield
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    except (notes.Closed, notes.Outdated) as exc:
        raise HTTPException(409, str(exc)) from exc


@router.get("/journal")
def journal(conn: Db) -> dict:
    return {"forecasts": notes.forecasts(conn), "calibration": notes.calibration(conn)}


@router.post("/journal", status_code=201)
def add_forecast(new: NewForecast, conn: Db) -> dict:
    if new.iso3 is not None:
        known_country(new.iso3)
    due = new.due.isoformat()
    if now() >= notes.due_end(due):
        raise HTTPException(422, "the due date has passed")
    notes.add_forecast(conn, new.question, new.iso3, due, new.chance, new.reason, now())
    return journal(conn)


@router.post("/journal/{id}/updates")
def update_forecast(id: int, new: Estimate, conn: Db) -> dict:
    with as_http():
        notes.update_forecast(conn, id, new.chance, new.reason, now())
    return journal(conn)


@router.post("/journal/{id}/resolve")
def resolve_forecast(id: int, answer: Answer, conn: Db) -> dict:
    if answer.known_at and answer.known_at > now():
        raise HTTPException(422, "the answer cannot be known in the future")
    with as_http():
        notes.resolve_forecast(conn, id, int(answer.happened), now(), answer.known_at)
    return journal(conn)


@router.delete("/journal/{id}")
def delete_forecast(id: int, conn: Db) -> dict:
    with as_http():
        notes.delete_forecast(conn, id)
    return journal(conn)


class Evidence(BaseModel):
    text: Title
    url: Annotated[str, StringConstraints(strip_whitespace=True, max_length=10_000)] = ""
    credibility: Literal[1, 2, 3]
    marks: list[Literal["CC", "C", "N", "I", "II"]]  # one per hypothesis, in the same order


class Assumption(BaseModel):
    text: Title
    confidence: Literal["solid", "caveated", "unsupported"]


class Analysis(BaseModel):
    title: Title
    hypotheses: list[Title] = Field(min_length=2, max_length=8)
    evidence: list[Evidence] = Field(max_length=100)
    assumptions: list[Assumption] = Field(max_length=100)
    version: int = 0

    @model_validator(mode="after")
    def marks_fit(self) -> "Analysis":
        if any(len(e.marks) != len(self.hypotheses) for e in self.evidence):
            raise ValueError("each piece of evidence needs one mark per hypothesis")
        return self


@router.get("/analyses")
def analyses(conn: Db) -> list[dict]:
    return [{**a.pop("body"), **a} for a in notes.analyses(conn)]


def _save(conn: sqlite3.Connection, id: int | None, new: Analysis) -> dict:
    body = new.model_dump(exclude={"title", "version"})
    with as_http():
        id = notes.save_analysis(conn, id, new.title, body, new.version, now())
    return next(a for a in analyses(conn) if a["id"] == id)


@router.post("/analyses", status_code=201)
def add_analysis(new: Analysis, conn: Db) -> dict:
    return _save(conn, None, new)


@router.put("/analyses/{id}")
def save_analysis(id: int, new: Analysis, conn: Db) -> dict:
    return _save(conn, id, new)


@router.delete("/analyses/{id}")
def remove_analysis(id: int, conn: Db) -> list[dict]:
    if not notes.remove(conn, "analyses", id):
        raise HTTPException(404, "no such analysis")
    return analyses(conn)
