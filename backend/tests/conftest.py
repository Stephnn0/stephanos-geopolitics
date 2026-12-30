"""Fixtures shared by several test files: map shapes, a seeded database and an API client."""

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app.db import connect, save_file
from app.main import create_app
from tests.gdelt_rows import make_event

GEOJSON = Path(__file__).resolve().parents[2] / "frontend" / "public" / "countries.geojson"


@pytest.fixture(scope="session")
def geojson() -> dict:
    return json.loads(GEOJSON.read_text(encoding="utf-8"))


LATEST = datetime(2026, 12, 25, 12, 0, tzinfo=UTC)


class Seed:
    """Writes events into the app's database. Every 15-minute stamp is marked loaded."""

    def __init__(self, path):
        self.conn = connect(path)
        self.next_id = 1

    def coverage(self, hours: float, end: datetime = LATEST) -> None:
        for i in range(int(hours * 4)):
            save_file(self.conn, (end - timedelta(minutes=15 * i)).strftime("%Y%m%d%H%M%S"), [])

    def add(self, n: int = 1, ago: float = 0, **changes) -> None:
        """n events, `ago` hours before LATEST, each with its own id and url unless given."""
        at = LATEST - timedelta(hours=ago)
        events = []
        for _ in range(n):
            fields = {"id": self.next_id, "url": f"https://example.com/{self.next_id}", **changes}
            events.append(make_event(added_at=at, **fields))
            self.next_id += 1
        save_file(self.conn, at.strftime("%Y%m%d%H%M%S"), events)


@pytest.fixture
def seed(tmp_path):
    s = Seed(tmp_path / "geo.db")
    yield s
    s.conn.close()


@pytest.fixture
def client(tmp_path, seed):
    with TestClient(create_app(db_path=tmp_path / "geo.db", ingest=False)) as c:
        yield c


@pytest.fixture
def online(tmp_path, seed):
    """An API client whose outside sources answer from `online.replies`: host -> function or reply."""
    replies = {}

    def handler(request):
        reply = replies.get(request.url.host, httpx.Response(503))
        return reply(request) if callable(reply) else reply

    app = create_app(tmp_path / "geo.db", ingest=False, transport=httpx.MockTransport(handler))
    with TestClient(app) as c:
        c.replies = replies
        yield c
