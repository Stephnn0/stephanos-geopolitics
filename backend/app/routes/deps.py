"""What several route files need."""

import sqlite3
from collections.abc import Iterator
from typing import Annotated, Literal

from fastapi import Depends, HTTPException, Request

from app.countries import all_countries
from app.datasets import Dataset, Loaded
from app.db import iso_utc, reader

Window = Literal["24h", "3d", "7d"]


def request_db(request: Request) -> Iterator[sqlite3.Connection]:
    conn = reader(request.app.state.db_path)
    try:
        yield conn
    finally:
        conn.close()


def known_country(iso3: str) -> str:
    if iso3 not in all_countries():
        raise HTTPException(404, "unknown country")
    return iso3


async def load(request: Request, ds: Dataset) -> Loaded:
    """An outside dataset, from the saved copy if need be. 503 if there has never been one."""
    loaded = await request.app.state.datasets.get(ds)
    if loaded is None:
        raise HTTPException(503, "this source is unavailable")
    return loaded


def age(loaded: Loaded) -> dict:
    """What every answer built on an outside dataset says about how old it is."""
    return {"fetched_at": iso_utc(loaded.fetched_at), "stale": loaded.stale}


Db = Annotated[sqlite3.Connection, Depends(request_db)]
KnownCountry = Annotated[str, Depends(known_country)]
