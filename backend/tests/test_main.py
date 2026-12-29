import time

import httpx
from fastapi.testclient import TestClient

from app.main import create_app


def test_lifespan_opens_db_without_ingest(tmp_path):
    app = create_app(db_path=tmp_path / "geo.db", ingest=False)
    with TestClient(app) as client:
        assert client.get("/api/health").json() == {"status": "ok"}
        assert app.state.status.files_total == 0
    assert (tmp_path / "geo.db").exists()


def test_lifespan_starts_ingest_in_background(tmp_path):
    def offline(request):
        raise httpx.ConnectError("offline", request=request)

    app = create_app(db_path=tmp_path / "geo.db", transport=httpx.MockTransport(offline))
    with TestClient(app) as client:
        # the UI is served immediately, while ingest runs in the background
        assert client.get("/api/health").status_code == 200
        deadline = time.monotonic() + 3
        while app.state.status.last_error is None and time.monotonic() < deadline:
            time.sleep(0.02)
        assert "offline" in app.state.status.last_error


def test_serves_the_built_frontend_beside_the_api(tmp_path):
    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.html").write_text("<title>Geo Tracker</title>")
    app = create_app(db_path=tmp_path / "geo.db", ingest=False, frontend=dist)
    with TestClient(app) as client:
        page = client.get("/")
        assert "Geo Tracker" in page.text
        assert page.headers["cache-control"] == "no-cache"  # a rebuild shows up on reload
        assert client.get("/api/health").json() == {"status": "ok"}
        assert client.get("/api/nope").status_code == 404


def test_runs_without_a_built_frontend(tmp_path):
    app = create_app(db_path=tmp_path / "geo.db", ingest=False, frontend=tmp_path / "missing")
    with TestClient(app) as client:
        assert client.get("/api/health").status_code == 200
