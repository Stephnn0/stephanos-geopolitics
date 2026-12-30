from datetime import UTC, datetime, timedelta

import pytest

from app.db import cache_get, cache_put, connect, events_between, prune, processed_stamps, save_file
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


def _totals(conn):
    return [tuple(r) for r in conn.execute("SELECT added_at, iso3, n, conflicts, m3, m4, total FROM totals")]


def test_totals_follow_events(tmp_path):
    conn = connect(tmp_path / "geo.db")
    at = datetime(2026, 12, 25, 12, tzinfo=UTC)
    events = [
        make_event(id=1, added_at=at, quad_class=4, mentions=500),  # capped at 100
        make_event(id=2, added_at=at, quad_class=3, mentions=20),
        make_event(id=3, added_at=at, quad_class=1, mentions=5),
    ]
    save_file(conn, "20261225120000", events)
    save_file(conn, "20261225120000", events)  # loading twice must not double-count
    assert _totals(conn) == [("2026-12-25T12:00:00Z", "CHN", 3, 2, 20, 100, 125)]
    prune(conn, at + timedelta(days=15))
    assert _totals(conn) == []


def test_totals_are_built_for_a_database_from_before_they_existed(tmp_path):
    conn = connect(tmp_path / "geo.db")
    save_file(conn, "20261225121500", [make_event(id=1)])
    conn.execute("DROP TABLE totals")
    conn.close()
    assert len(_totals(connect(tmp_path / "geo.db"))) == 1


def test_cache_round_trip(tmp_path):
    path = tmp_path / "geo.db"
    connect(path).close()
    assert cache_get(path, "k") is None
    cache_put(path, "k", {"a": 1}, NOW)
    cache_put(path, "k", {"a": 2}, NOW + timedelta(minutes=1))
    assert cache_get(path, "k") == ({"a": 2}, NOW + timedelta(minutes=1))


def test_totals_from_an_older_version_are_rebuilt(tmp_path):
    conn = connect(tmp_path / "geo.db")
    save_file(conn, "20261225121500", [make_event(id=1, quad_class=4)])
    conn.execute("ALTER TABLE totals DROP COLUMN conflicts")
    conn.close()
    assert _totals(connect(tmp_path / "geo.db"))[0][3] == 1


def test_events_between_two_countries_in_either_direction(conn):
    def event(i, minutes, a, b, **changes):
        return make_event(id=i, added_at=NOW - timedelta(minutes=minutes), actor1_iso3=a, actor2_iso3=b,
                          **{"url": f"https://x/{i}", **changes})

    save_file(conn, "20261225120000", [
        event(1, 30, "USA", "CHN"), event(2, 15, "CHN", "USA"), event(3, 0, "USA", "RUS"),
        event(4, 45, "CHN", "USA", url="https://x/2"),  # same article
    ])
    assert [e["id"] for e in events_between(conn, "USA", "CHN", 10)] == [2, 1]
    assert [e["id"] for e in events_between(conn, "CHN", "USA", 1)] == [2]
