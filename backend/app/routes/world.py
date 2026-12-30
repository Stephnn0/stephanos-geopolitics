"""Routes that look beyond one country's news: relations and outside datasets."""

from fastapi import APIRouter, HTTPException

from app.countries import country_info
from app.daily import pair_history
from app.db import events_between
from app.evidence import with_outlets
from app.routes.deps import Db, known_country
from app.un_votes import gap

router = APIRouter(prefix="/api")


@router.get("/pair/{a}/{b}")
def pair(a: str, b: str, conn: Db) -> dict:
    if known_country(a) == known_country(b):
        raise HTTPException(422, "choose two different countries")
    return {
        "a": country_info(a),
        "b": country_info(b),
        "days": pair_history(conn, a, b),
        "votes": gap(a, b),
        "events": with_outlets(conn, events_between(conn, a, b, 10)),
    }
