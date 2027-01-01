"""App factory, routes and the background ingest loop."""

import asyncio
import contextlib
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

import httpx
from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.responses import JSONResponse, Response

from app.around import around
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
    top_events,
)
from app.datasets import DatasetClient
from app.evidence import with_outlets
from app.facts import FactsClient, FactsUnavailable
from app.gdelt import CATEGORY_LABELS
from app.headlines import HeadlineClient
from app.ingest import SyncStatus, refresh, run_forever
from app.routes import notes, past, sources, stored, world
from app.routes.deps import Db, KnownCountry, Window
from app.summaries import MOST, add_summaries, summaries, urls_of
from app.top import top_news

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB_PATH = ROOT / "data" / "geo.db"
DEFAULT_FRONTEND = ROOT / "frontend" / "dist"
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
        app.state.http = client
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
            # Cancelling the loop does not stop a thread it started, and that thread may be using conn.
            await asyncio.get_running_loop().shutdown_default_executor()
            conn.close()

    app = FastAPI(title="Geo Tracker", lifespan=lifespan)
    app.state.db_path = db_path or DEFAULT_DB_PATH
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

    @app.post("/api/refresh")
    async def refresh_now(conn: Db) -> dict:
        """Look for new events now, not at the next round. Answers with the new status."""
        await refresh(app.state.db_path, app.state.http, app.state.status)
        return status(conn)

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

    @app.get("/api/top")
    def top(conn: Db) -> list[dict]:
        return with_outlets(conn, top_news(conn))

    @app.get("/api/around")
    def around_the_world(conn: Db) -> list[dict]:
        return around(conn)

    @app.get("/api/summaries")
    async def event_summaries(conn: Db, ids: Annotated[str, Query(pattern=r"^\d{1,18}(,\d{1,18})*$")]) -> dict[int, dict]:
        """What the stories behind some events say of themselves. Only events in the app are looked up."""
        wanted = [int(i) for i in ids.split(",")][:MOST]
        await add_summaries(conn, app.state.http, urls_of(conn, wanted))
        return summaries(conn, wanted)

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

    app.include_router(world.router)
    app.include_router(notes.router)
    app.include_router(sources.router)
    app.include_router(past.router)
    app.include_router(stored.router)

    if frontend.is_dir():  # last, so it never shadows an API route
        app.mount("/", Frontend(directory=frontend, html=True))

    return app
