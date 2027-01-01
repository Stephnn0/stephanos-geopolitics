"""Places, companies, history, yearly figures and faces: what the pictures of a country are drawn from."""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import Response

from app.articles import people_now
from app.faces import face, faces
from app.outlets import logo_type
from app.past import one_year
from app.routes.deps import Db, KnownCountry, age, load
from app.routes.world import leaders_of
from app.sources.series import series_of
from app.stored import companies, places, timeline

router = APIRouter(prefix="/api")


@router.get("/country/{iso3}/places")
def country_places(iso3: KnownCountry) -> dict:
    return places(iso3)


@router.get("/country/{iso3}/companies")
def country_companies(iso3: KnownCountry) -> list[dict]:
    return companies(iso3)


@router.get("/country/{iso3}/timeline")
def country_timeline(iso3: KnownCountry) -> list[dict]:
    return timeline(iso3)


@router.get("/country/{iso3}/series")
async def country_series(iso3: KnownCountry, request: Request) -> dict:
    loaded = await load(request, series_of(iso3))
    return {**age(loaded), **loaded.value}


@router.get("/country/{iso3}/faces")
async def country_faces(iso3: KnownCountry, request: Request, conn: Db, year: Annotated[int | None, Query(ge=2020, le=2100)] = None) -> dict:
    """Photos of a country's leaders and people in the news, or of those named in one year. The app picks the names."""
    if year:
        people = {p["name"]: None for p in one_year(conn, iso3, year)["people"]}
    else:
        people = {p["name"]: None for p in people_now(conn, iso3)}
        people |= {p["name"]: p["id"] for p in (await leaders_of(iso3, request.app.state.datasets))["people"]}
    return await faces(conn, request.app.state.http, people)


@router.get("/face")
def one_face(name: Annotated[str, Query(min_length=1, max_length=200)], conn: Db) -> Response:
    body = face(conn, name)
    if body is None:
        raise HTTPException(404, "no photo")
    return Response(body, media_type=logo_type(body), headers={"x-content-type-options": "nosniff", "cache-control": "max-age=604800"})
