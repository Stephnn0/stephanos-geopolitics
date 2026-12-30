"""What the archive since 2020 says about a country, and who is in its news."""

from typing import Annotated

from fastapi import APIRouter, Path

from app.articles import people_now
from app.past import one_year, overview
from app.routes.deps import Db, KnownCountry

router = APIRouter(prefix="/api/country/{iso3}")


@router.get("/past")
def past(iso3: KnownCountry, conn: Db) -> dict:
    return overview(conn, iso3)


@router.get("/past/{year}")
def past_year(iso3: KnownCountry, year: Annotated[int, Path(ge=2020, le=2100)], conn: Db) -> dict:
    return one_year(conn, iso3, year)


@router.get("/people")
def people(iso3: KnownCountry, conn: Db) -> list[dict]:
    return people_now(conn, iso3)
