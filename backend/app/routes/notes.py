"""What the person writes: watchlist, signposts, forecasts and analyses."""

from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, model_validator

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
