"""App factory, routes and the background ingest loop."""

import asyncio
import contextlib
import logging
import sqlite3
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Literal

import httpx
from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.responses import JSONResponse, Response

from app.countries import all_countries, country_info
from app.daily import unusual
from app.db import (
    category_mix,
    connect,
    country_scores,
    counterparts,
    coverage,
    iso_utc,
    latest_events,
    located_events,
    reader,
    top_events,
)
from app.datasets import DatasetClient
from app.evidence import with_outlets
from app.facts import FactsClient, FactsUnavailable
from app.gdelt import CATEGORY_LABELS
from app.headlines import HeadlineClient
from app.ingest import SyncStatus, run_forever

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB_PATH = ROOT / "data" / "geo.db"
DEFAULT_FRONTEND = ROOT / "frontend" / "dist"
Window = Literal["24h", "3d", "7d"]
NO_EVENTS = {"score": None, "change": None, "events": 0, "conflicts": 0}
USER_AGENT = "geo-tracker/0.1 (local app)"
HOSTS = ["127.0.0.1", "localhost", "testserver"]  # the last is what TestClient calls itself
ORIGINS = {f"http://{h}:{port}" for h in ("127.0.0.1", "localhost") for port in (8765, 5173)}


class Frontend(StaticFiles):
    """The built UI. The browser re-checks each file, so a rebuild shows up on reload."""

    def file_response(self, *args, **kwargs) -> Response:
        response = super().file_response(*args, **kwargs)
        response.headers["cache-control"] = "no-cache"
        return response


def selected_categories(categories: str | None = None) -> list[str]:
    """?categories=a,b -> list. Absent means all; present but empty means none."""
    if categories is None:
        return list(CATEGORY_LABELS)
    chosen = [c for c in categories.split(",") if c]
    if unknown := set(chosen) - set(CATEGORY_LABELS):
        raise HTTPException(422, f"unknown categories: {', '.join(sorted(unknown))}")
    return chosen


def known_country(iso3: str) -> str:
    if iso3 not in all_countries():
        raise HTTPException(404, "unknown country")
    return iso3


KnownCountry = Annotated[str, Depends(known_country)]
Categories = Annotated[list[str], Depends(selected_categories)]


def create_app(
    db_path: Path | None = None,
    ingest: bool = True,
    transport: httpx.AsyncBaseTransport | None = None,
    frontend: Path = DEFAULT_FRONTEND,
) -> FastAPI:
    """Build the app. Serve it with uvicorn on 127.0.0.1:8765 only.

    ingest=False skips the GDELT loop (tests); `transport` lets tests mock the network.
    """
    if not logging.getLogger().handlers:
        logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        conn = connect(db_path or DEFAULT_DB_PATH)
        app.state.conn = conn
        app.state.status = SyncStatus()
        client = httpx.AsyncClient(
            transport=transport, timeout=60, follow_redirects=True, headers={"User-Agent": USER_AGENT}
        )
        app.state.headlines = HeadlineClient(client, db_path or DEFAULT_DB_PATH)
        app.state.facts = FactsClient(client, db_path or DEFAULT_DB_PATH)
        app.state.datasets = DatasetClient(client, db_path or DEFAULT_DB_PATH)
        task = asyncio.create_task(run_forever(conn, client, app.state.status)) if ingest else None
        try:
            yield
        finally:
            if task:
                task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await task
            await client.aclose()
            conn.close()

    app = FastAPI(title="Geo Tracker", lifespan=lifespan)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=HOSTS)

    @app.middleware("http")
    async def refuse_other_sites(request: Request, call_next) -> Response:
        """Any page in the browser can send requests here; only the app's own may write."""
        origin = request.headers.get("origin")
        if request.method not in ("GET", "HEAD") and origin and origin not in ORIGINS:
            return JSONResponse({"detail": "other sites may not write"}, 403)
        return await call_next(request)

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    def request_db() -> Iterator[sqlite3.Connection]:
        conn = reader(db_path or DEFAULT_DB_PATH)
        try:
            yield conn
        finally:
            conn.close()

    Db = Annotated[sqlite3.Connection, Depends(request_db)]

    @app.get("/api/status")
    def status(conn: Db) -> dict:
        s: SyncStatus = app.state.status
        through, hours, loaded_at = coverage(conn)
        return {
            "last_success": iso_utc(s.last_success) if s.last_success else loaded_at,
            "last_error": s.last_error,
            "offline": s.offline,
            "syncing": s.syncing,
            "files_loaded": s.files_loaded,
            "files_total": s.files_total,
            "coverage_hours": hours,
            "data_through": iso_utc(through) if through else None,
        }

    @app.get("/api/countries")
    def countries(window: Window, conn: Db) -> list[dict]:
        scores = country_scores(conn, window)
        return [
            {**country_info(iso3), **scores.get(iso3, NO_EVENTS)} for iso3 in all_countries()
        ]

    @app.get("/api/unusual")
    def unusual_today(conn: Db) -> dict:
        return unusual(conn)

    @app.get("/api/events")
    def events(
        window: Window,
        conn: Db,
        categories: Categories,
        limit: Annotated[int, Query(ge=1, le=2000)] = 2000,
    ) -> list[dict]:
        return located_events(conn, window, categories, limit)

    @app.get("/api/feed")
    def feed(
        conn: Db, categories: Categories, limit: Annotated[int, Query(ge=1, le=200)] = 30
    ) -> list[dict]:
        return with_outlets(conn, latest_events(conn, categories, limit))

    @app.get("/api/country/{iso3}")
    def country(iso3: KnownCountry, window: Window, conn: Db, categories: Categories) -> dict:
        pairs = [
            {
                **country_info(p["iso3"]),
                "events": p["events"],
                "avg_goldstein": round(p["avg_goldstein"], 1),
            }
            for p in counterparts(conn, window, iso3)
        ]
        return {
            **country_info(iso3),
            **country_scores(conn, window, iso3).get(iso3, NO_EVENTS),
            "mix": category_mix(conn, window, iso3),
            "top_events": with_outlets(conn, top_events(conn, window, iso3, categories)),
            "hostile": [p for p in pairs if p["avg_goldstein"] < 0][:5],
            "friendly": [p for p in reversed(pairs) if p["avg_goldstein"] > 0][:5],
        }

    @app.get("/api/country/{iso3}/headlines")
    async def country_headlines(iso3: KnownCountry, request: Request) -> dict:
        return await app.state.headlines.get(iso3, abandoned=request.is_disconnected)

    @app.get("/api/country/{iso3}/facts")
    async def country_facts(iso3: KnownCountry) -> list[dict]:
        try:
            return await app.state.facts.get(iso3)
        except FactsUnavailable:
            raise HTTPException(503, "World Bank data is unavailable") from None

    if frontend.is_dir():  # last, so it never shadows an API route
        app.mount("/", Frontend(directory=frontend, html=True))

    return app
