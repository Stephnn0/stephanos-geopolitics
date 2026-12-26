"""App factory, routes and the background ingest loop."""

from __future__ import annotations

import asyncio
import contextlib
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI

from app.db import connect
from app.ingest import SyncStatus, run_forever

DEFAULT_DB_PATH = Path(__file__).resolve().parents[2] / "data" / "geo.db"
USER_AGENT = "geo-tracker/0.1 (local app)"


def create_app(
    db_path: Path | None = None,
    ingest: bool = True,
    transport: httpx.AsyncBaseTransport | None = None,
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

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    return app
