"""Other websites open in the same browser must not be able to use the local server."""

import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture
def client(tmp_path):
    app = create_app(db_path=tmp_path / "geo.db", ingest=False, frontend=tmp_path / "none")
    app.post("/api/echo")(lambda: {"ok": True})
    with TestClient(app) as c:
        yield c


@pytest.mark.parametrize("origin", ["https://evil.example", "null", "http://127.0.0.1:9999"])
def test_writes_from_another_site_are_refused(client, origin):
    assert client.post("/api/echo", headers={"Origin": origin}).status_code == 403


@pytest.mark.parametrize("origin", ["http://127.0.0.1:8765", "http://localhost:5173"])
def test_writes_from_the_app_pass(client, origin):
    assert client.post("/api/echo", headers={"Origin": origin}).json() == {"ok": True}


def test_reads_do_not_need_an_origin(client):
    assert client.get("/api/health", headers={"Origin": "https://evil.example"}).status_code == 200


def test_an_unknown_host_name_is_refused(client):
    assert client.get("/api/health", headers={"Host": "evil.example"}).status_code == 400
