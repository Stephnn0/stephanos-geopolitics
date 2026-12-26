"""SQLite schema and all SQL."""

from __future__ import annotations

import sqlite3
from datetime import UTC, datetime, timedelta
from pathlib import Path

from app.gdelt import Event

SCHEMA = """
CREATE TABLE IF NOT EXISTS events (
    id          INTEGER PRIMARY KEY,
    added_at    TEXT NOT NULL,     -- UTC ISO 8601, e.g. 2026-12-25T12:15:00Z
    event_date  TEXT NOT NULL,     -- YYYY-MM-DD
    iso3        TEXT NOT NULL,
    actor1      TEXT NOT NULL,
    actor2      TEXT NOT NULL,
    actor1_iso3 TEXT,
    actor2_iso3 TEXT,
    event_code  TEXT NOT NULL,
    category    TEXT NOT NULL,
    quad_class  INTEGER NOT NULL,
    goldstein   REAL NOT NULL,
    mentions    INTEGER NOT NULL,
    tone        REAL NOT NULL,
    place       TEXT NOT NULL,
    lat         REAL,
    lon         REAL,
    precise     INTEGER NOT NULL,
    url         TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_added_iso3 ON events (added_at, iso3);
CREATE INDEX IF NOT EXISTS events_iso3_added ON events (iso3, added_at);

CREATE TABLE IF NOT EXISTS files (
    stamp     TEXT PRIMARY KEY,    -- GDELT file stamp, YYYYMMDDHHMMSS (UTC)
    loaded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cache (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    fetched_at TEXT NOT NULL
);
"""


def iso_utc(dt: datetime) -> str:
    """Aware datetime -> '2026-12-25T12:15:00Z'."""
    return dt.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def connect(path: Path) -> sqlite3.Connection:
    """Open (creating if needed) the database in WAL mode and ensure the schema exists.

    check_same_thread=False because callers run queries via asyncio.to_thread;
    they must not use one connection from two threads at the same time.
    """
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    conn.executescript(SCHEMA)
    return conn


_INSERT = """
INSERT OR IGNORE INTO events (
    id, added_at, event_date, iso3, actor1, actor2, actor1_iso3, actor2_iso3, event_code,
    category, quad_class, goldstein, mentions, tone, place, lat, lon, precise, url
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
"""


def _event_row(e: Event) -> tuple:
    return (
        e.id, iso_utc(e.added_at), e.event_date.isoformat(), e.iso3, e.actor1, e.actor2,
        e.actor1_iso3, e.actor2_iso3, e.event_code, e.category, e.quad_class, e.goldstein,
        e.mentions, e.tone, e.place, e.lat, e.lon, int(e.precise), e.url,
    )


def save_file(conn: sqlite3.Connection, stamp: str, events: list[Event]) -> int:
    """Insert a file's events and mark the file processed, in one transaction.

    Returns the number of newly inserted events (duplicates are ignored).
    """
    with conn:
        before = conn.total_changes
        conn.executemany(_INSERT, [_event_row(e) for e in events])
        inserted = conn.total_changes - before
        conn.execute(
            "INSERT OR REPLACE INTO files (stamp, loaded_at) VALUES (?, ?)",
            (stamp, iso_utc(datetime.now(UTC))),
        )
    return inserted


def processed_stamps(conn: sqlite3.Connection) -> set[str]:
    """Stamps (YYYYMMDDHHMMSS) of every file already loaded."""
    return {r[0] for r in conn.execute("SELECT stamp FROM files")}


def prune(conn: sqlite3.Connection, now: datetime, days: int = 14) -> int:
    """Delete events added, and file markers stamped, more than `days` before `now`.

    Returns the number of events deleted.
    """
    cutoff = now - timedelta(days=days)
    with conn:
        deleted = conn.execute("DELETE FROM events WHERE added_at < ?", (iso_utc(cutoff),))
        conn.execute(
            "DELETE FROM files WHERE stamp < ?", (cutoff.astimezone(UTC).strftime("%Y%m%d%H%M%S"),)
        )
    return deleted.rowcount
