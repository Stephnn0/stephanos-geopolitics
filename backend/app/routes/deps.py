"""What several route files need."""

import sqlite3
from collections.abc import Iterator
from typing import Annotated, Literal

from fastapi import Depends, HTTPException, Request

from app.countries import all_countries
from app.db import reader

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


Db = Annotated[sqlite3.Connection, Depends(request_db)]
KnownCountry = Annotated[str, Depends(known_country)]
