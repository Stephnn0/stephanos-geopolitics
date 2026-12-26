from datetime import UTC, datetime, timedelta

import pytest

from app.db import connect, prune, processed_stamps, save_file
from tests.gdelt_rows import make_event

NOW = datetime(2026, 12, 25, 12, 0, tzinfo=UTC)


@pytest.fixture
def conn(tmp_path):
    c = connect(tmp_path / "geo.db")
    yield c
    c.close()


def count(conn, table):
    return conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]


def test_connect_creates_schema_in_wal_mode(conn):
    tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    assert {"events", "files", "cache"} <= tables
    assert conn.execute("PRAGMA journal_mode").fetchone()[0] == "wal"


def test_connect_twice_is_fine(tmp_path):
    connect(tmp_path / "geo.db").close()
    connect(tmp_path / "geo.db").close()


def test_save_file_stores_events_and_marker(conn):
    events = [make_event(id=1), make_event(id=2)]
    assert save_file(conn, "20261225120000", events) == 2
    assert count(conn, "events") == 2
    assert processed_stamps(conn) == {"20261225120000"}


def test_save_file_twice_is_idempotent(conn):
    events = [make_event(id=1), make_event(id=2)]
    save_file(conn, "20261225120000", events)
    assert save_file(conn, "20261225120000", events) == 0
    assert count(conn, "events") == 2


def test_save_file_round_trips_fields(conn):
    e = make_event(id=7, lat=None, lon=None, precise=False)
    save_file(conn, "20261225120000", [e])
    row = conn.execute("SELECT * FROM events WHERE id = 7").fetchone()
    assert row["added_at"] == "2026-12-25T12:15:00Z"
    assert row["event_date"] == "2026-12-24"
    assert row["iso3"] == "CHN"
    assert row["lat"] is None and row["precise"] == 0


def test_save_file_empty_still_marks(conn):
    save_file(conn, "20261225120000", [])
    assert processed_stamps(conn) == {"20261225120000"}


def test_prune(conn):
    old, recent = NOW - timedelta(days=15), NOW - timedelta(days=13)
    save_file(conn, old.strftime("%Y%m%d%H%M%S"), [make_event(id=1, added_at=old)])
    save_file(conn, recent.strftime("%Y%m%d%H%M%S"), [make_event(id=2, added_at=recent)])
    assert prune(conn, NOW) == 1
    assert [r[0] for r in conn.execute("SELECT id FROM events")] == [2]
    assert processed_stamps(conn) == {recent.strftime("%Y%m%d%H%M%S")}
