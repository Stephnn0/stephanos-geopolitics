"""Routes that look beyond one country's news: relations and outside datasets."""

import asyncio
from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Request

from app.countries import country_info
from app.daily import pair_history
from app.db import conflicts_near, events_between
from app.evidence import with_outlets
from app.factbook import AS_OF, about, traits
from app.routes.deps import Db, KnownCountry, Window, age, known_country, load
from app.sources.gpr import RISK
from app.sources.leaders import HEADS, MINISTERS, cabinet_of, pick
from app.sources.ofac import SANCTIONS
from app.sources.portwatch import CHOKEPOINTS
from app.sources.profile import WORLD_BANK, build, displaced_people
from app.sources.rankings import METRICS, rank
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


@router.get("/traits")
def country_traits() -> dict:
    """What the globe's filters sort countries by."""
    return {"as_of": AS_OF, "countries": traits()}


@router.get("/country/{iso3}/about")
def country_about(iso3: KnownCountry) -> dict:
    """Slow facts: founding, form of government, and the eight building blocks."""
    found = about(iso3)
    if found is None:
        raise HTTPException(404, "nothing on this country")
    return {**country_info(iso3), "as_of": AS_OF, **{k: v for k, v in found.items() if k != "leaders_page"}}


@router.get("/country/{iso3}/leaders")
async def country_leaders(iso3: KnownCountry, request: Request) -> dict:
    """Up to five people who run it now. `missing` names sources that could not be loaded."""
    client = request.app.state.datasets
    known = about(iso3) or {}
    page, government = known.get("leaders_page"), known.get("government", "")
    heads, cabinet = await asyncio.gather(client.get(HEADS), client.get(cabinet_of(page)) if page else _nothing())
    ministers = await client.get(MINISTERS)  # after the heads: Wikidata limits how much runs at once
    loaded = [d for d in (heads, cabinet, ministers) if d]
    if not loaded:
        raise HTTPException(503, "these sources are unavailable")
    down = (("Wikidata", not (heads and ministers)), ("CIA World Leaders", bool(page) and not cabinet))
    return {
        **age(min(loaded, key=lambda d: d.fetched_at)),
        "stale": any(d.stale for d in loaded),
        "missing": [name for name, is_down in down if is_down],
        "people": pick(
            heads.value.get(iso3, {}) if heads else {},
            cabinet.value if cabinet else None,
            ministers.value.get(iso3, []) if ministers else [],
            presidential="presidential" in government and "semi" not in government,
        ),
    }


async def _nothing() -> None:
    return None


@router.get("/profile")
async def profile(iso3: str, request: Request) -> dict:
    """One to four countries side by side. `missing` names sources that could not be loaded."""
    chosen = [known_country(c) for c in iso3.split(",") if c]
    if not 1 <= len(chosen) <= 4 or len(set(chosen)) < len(chosen):
        raise HTTPException(422, "choose one to four different countries")
    client = request.app.state.datasets
    people, *bank = await asyncio.gather(
        client.get(displaced_people(datetime.now(UTC).year)), *map(client.get, WORLD_BANK.values())
    )
    loaded = [d for d in (people, *bank) if d]
    if not loaded:
        raise HTTPException(503, "these sources are unavailable")
    tables = {key: d.value for key, d in zip(WORLD_BANK, bank, strict=True) if d}
    missing = [name for name, down in (("World Bank", not all(bank)), ("UNHCR", not people)) if down]
    return {
        **age(min(loaded, key=lambda d: d.fetched_at)),
        "stale": any(d.stale for d in loaded),
        "missing": missing,
        "countries": [build(c, tables | (people.value if people else {})) for c in chosen],
    }


@router.get("/rankings/{key}")
async def rankings(key: str, request: Request) -> dict:
    """Every country on one figure, highest first, and the list of figures there are."""
    metric = next((m for m in METRICS if m.key == key), None)
    if metric is None:
        raise HTTPException(404, "unknown figure")
    loaded = await load(request, metric.dataset)
    shown = [{"key": m.key, "block": m.block, "label": m.label, "unit": m.unit} for m in METRICS]
    return {
        **age(loaded),
        "metrics": shown,
        "metric": next(m for m in shown if m["key"] == key),
        "countries": rank(loaded.value),
    }


@router.get("/risk")
async def risk(request: Request, iso3: str | None = None) -> dict:
    """The world's risk index, and one country's if asked. `available` lists those that have one."""
    if iso3 is not None:
        known_country(iso3)
    loaded = await load(request, RISK)
    countries = loaded.value["countries"]
    return {
        **age(loaded),
        "world": loaded.value["world"],
        "country": countries.get(iso3),
        "available": sorted(countries),
    }


NEAR_KM = 300


@router.get("/chokepoints")
async def chokepoints(window: Window, conn: Db, request: Request) -> dict:
    """Straits and canals, most conflict news within NEAR_KM first."""
    loaded = await load(request, CHOKEPOINTS)

    def with_news(point: dict) -> dict:
        count, events = conflicts_near(conn, window, point["lat"], point["lon"], NEAR_KM)
        return {**point, "nearby_conflicts": count, "events": with_outlets(conn, events)}

    points = await asyncio.to_thread(lambda: [with_news(p) for p in loaded.value])
    points.sort(key=lambda p: -p["nearby_conflicts"])  # ties stay busiest first
    return {**age(loaded), "chokepoints": points}
