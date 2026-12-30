"""Routes that look beyond one country's news: relations and outside datasets."""

from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Request

from app.countries import country_info
from app.daily import pair_history
from app.db import events_between
from app.evidence import with_outlets
from app.routes.deps import Db, KnownCountry, age, known_country, load
from app.sources.ofac import SANCTIONS
from app.sources.views import FORECASTS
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


def coming(months: list[dict]) -> list[dict]:
    """This month and later. A run keeps months that have passed until the next one is out."""
    this_month = datetime.now(UTC).strftime("%Y-%m")
    return [m for m in months if m["month"] >= this_month]


@router.get("/country/{iso3}/forecast")
async def country_forecast(iso3: KnownCountry, request: Request) -> dict:
    loaded = await load(request, FORECASTS)
    return {**age(loaded), "months": coming(loaded.value.get(iso3, []))}


@router.get("/forecasts")
async def forecasts(request: Request) -> dict:
    """Every country's nearest forecast month, highest chance first."""
    loaded = await load(request, FORECASTS)
    nearest = [
        {**country_info(iso3), **months[0]}
        for iso3, all_months in loaded.value.items()
        if (months := coming(all_months))
    ]
    nearest.sort(key=lambda c: (-c["chance"], -c["deaths"], c["name"]))
    return {**age(loaded), "countries": nearest}


@router.get("/country/{iso3}/sanctions")
async def country_sanctions(iso3: KnownCountry, request: Request) -> dict:
    loaded = await load(request, SANCTIONS)
    return {**age(loaded), **loaded.value.get(iso3, {"names": 0, "programs": []})}
