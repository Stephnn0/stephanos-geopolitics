"""SQLite schema and all SQL."""

from __future__ import annotations

import json
import sqlite3
from contextlib import closing
from datetime import UTC, datetime, timedelta
from math import cos, radians
from pathlib import Path
from typing import Any

from app.countries import country_info
from app.gdelt import CATEGORY_LABELS, Event
from app.geo import distance_km
from app.scoring import MENTION_CAP, tension_score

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
CREATE INDEX IF NOT EXISTS events_actor1 ON events (actor1_iso3, added_at);
CREATE INDEX IF NOT EXISTS events_actor2 ON events (actor2_iso3, added_at);
CREATE INDEX IF NOT EXISTS events_conflict_place ON events (lat, added_at, lon)
    WHERE precise = 1 AND quad_class IN (3, 4);
CREATE INDEX IF NOT EXISTS events_story ON events (
    iso3, event_date, substr(event_code, 1, 2), actor1_iso3, actor2_iso3
);

-- Score inputs per country per file, derived from events. Summing events directly took over
-- a second at 700,000 rows; per file rather than per hour keeps window edges exact.
CREATE TABLE IF NOT EXISTS totals (
    added_at TEXT NOT NULL,
    iso3     TEXT NOT NULL,
    n         INTEGER NOT NULL,
    conflicts INTEGER NOT NULL,    -- events of quad_class 3 or 4
    m3       INTEGER NOT NULL,     -- capped mentions, quad_class 3
    m4       INTEGER NOT NULL,     -- capped mentions, quad_class 4
    total    INTEGER NOT NULL,     -- capped mentions, all events
    PRIMARY KEY (added_at, iso3)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS files (
    stamp     TEXT PRIMARY KEY,    -- GDELT file stamp, YYYYMMDDHHMMSS (UTC)
    loaded_at TEXT NOT NULL,
    missing   INTEGER NOT NULL DEFAULT 0  -- 1: never published, so given up on
);

-- One row per UTC day, kept long after the raw events are pruned.
CREATE TABLE IF NOT EXISTS daily_coverage (
    day   TEXT PRIMARY KEY,        -- YYYY-MM-DD, from added_at
    files INTEGER NOT NULL         -- how many of the day's 96 files were loaded
);
CREATE TABLE IF NOT EXISTS daily_country (
    day TEXT NOT NULL, iso3 TEXT NOT NULL, n INTEGER NOT NULL, conflicts INTEGER NOT NULL,
    PRIMARY KEY (day, iso3)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS daily_pair (
    day TEXT NOT NULL, a TEXT NOT NULL, b TEXT NOT NULL,   -- a < b
    n INTEGER NOT NULL, conflicts INTEGER NOT NULL, cooperation INTEGER NOT NULL,
    goldstein_sum REAL NOT NULL,
    PRIMARY KEY (a, b, day)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS daily_outlet (
    day TEXT NOT NULL, domain TEXT NOT NULL, n INTEGER NOT NULL,   -- n: articles
    PRIMARY KEY (day, domain)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS daily_reporter (
    day TEXT NOT NULL, name TEXT NOT NULL, domain TEXT NOT NULL, n INTEGER NOT NULL,
    PRIMARY KEY (day, name, domain)
) WITHOUT ROWID;

-- People named in the stories about a country. A finished day keeps the main ones only.
CREATE TABLE IF NOT EXISTS daily_person (
    iso3 TEXT NOT NULL, day TEXT NOT NULL, name TEXT NOT NULL, n INTEGER NOT NULL,   -- n: stories
    PRIMARY KEY (iso3, day, name)
) WITHOUT ROWID;

-- The archive: one day a week since 2020, filled by `make past`. Never pruned.
CREATE TABLE IF NOT EXISTS past_days (
    day        TEXT PRIMARY KEY,    -- the day of the weekly series
    file_day   TEXT,                -- the day really read, up to 3 later; NULL if GDELT has none
    has_people INTEGER NOT NULL,
    loaded_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS past_totals (   -- every event of the day, not only those kept
    iso3 TEXT NOT NULL, day TEXT NOT NULL, category TEXT NOT NULL,
    n INTEGER NOT NULL, m3 INTEGER NOT NULL, m4 INTEGER NOT NULL, total INTEGER NOT NULL,  -- as in totals
    PRIMARY KEY (iso3, day, category)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS past_people (
    iso3 TEXT NOT NULL, day TEXT NOT NULL, name TEXT NOT NULL, n INTEGER NOT NULL,   -- n: stories
    PRIMARY KEY (iso3, day, name)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS past_events (   -- each country's main events, at most 100 a year
    id INTEGER PRIMARY KEY, day TEXT NOT NULL, iso3 TEXT NOT NULL, category TEXT NOT NULL,
    actor1 TEXT NOT NULL, actor2 TEXT NOT NULL, actor1_iso3 TEXT, actor2_iso3 TEXT,
    quad_class INTEGER NOT NULL, goldstein REAL NOT NULL, mentions INTEGER NOT NULL,
    place TEXT NOT NULL, url TEXT NOT NULL, domain TEXT NOT NULL,
    people TEXT NOT NULL,           -- JSON list of names
    place_in_day INTEGER NOT NULL   -- 1 is the country's most mentioned event of that day
);
CREATE INDEX IF NOT EXISTS past_events_country ON past_events (iso3, day);
CREATE INDEX IF NOT EXISTS past_events_domain ON past_events (domain);

-- Who wrote the stories behind the events, from GDELT's article files. Pruned with the events.
CREATE TABLE IF NOT EXISTS article_files (stamp TEXT PRIMARY KEY) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS articles (
    url TEXT PRIMARY KEY, added_at TEXT NOT NULL, domain TEXT NOT NULL, title TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS articles_domain ON articles (domain, added_at);
CREATE TABLE IF NOT EXISTS bylines (
    url TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY (url, name)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS bylines_name ON bylines (name);

-- Looked up once per website. A NULL name or logo means there is none.
CREATE TABLE IF NOT EXISTS outlet_names (domain TEXT PRIMARY KEY, name TEXT, checked_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS logos (domain TEXT PRIMARY KEY, body BLOB, fetched_at TEXT NOT NULL);

-- Written by the person using the app. Never pruned.
CREATE TABLE IF NOT EXISTS watch (iso3 TEXT PRIMARY KEY, added_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS signposts (
    id         INTEGER PRIMARY KEY,
    iso3       TEXT NOT NULL,
    metric     TEXT NOT NULL,      -- score, conflicts or unusual
    threshold  REAL,               -- NULL for unusual
    created_at TEXT NOT NULL,
    above      INTEGER NOT NULL DEFAULT 0,  -- the condition held at the last check
    met_at     TEXT,
    seen_at    TEXT
);
CREATE TABLE IF NOT EXISTS forecasts (
    id          INTEGER PRIMARY KEY,
    question    TEXT NOT NULL,
    iso3        TEXT,
    due         TEXT NOT NULL,     -- YYYY-MM-DD
    created_at  TEXT NOT NULL,
    outcome     INTEGER,           -- 1 happened, 0 did not, NULL open
    resolved_at TEXT,
    known_at    TEXT               -- when the outcome was known; later estimates do not count
);
CREATE TABLE IF NOT EXISTS forecast_updates (
    id          INTEGER PRIMARY KEY,
    forecast_id INTEGER NOT NULL,
    chance      INTEGER NOT NULL,  -- percent, 1 to 99
    reason      TEXT NOT NULL,
    made_at     TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS analyses (
    id         INTEGER PRIMARY KEY,
    title      TEXT NOT NULL,
    body       TEXT NOT NULL,      -- JSON
    version    INTEGER NOT NULL,   -- goes up with each save, so an older tab cannot overwrite
    updated_at TEXT NOT NULL
);

-- What a story's own page says it is about, kept as long as its events. A NULL body means it says nothing.
CREATE TABLE IF NOT EXISTS summaries (url TEXT PRIMARY KEY, title TEXT, body TEXT, fetched_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS cache (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    fetched_at TEXT NOT NULL
);
"""

# For databases made before these existed. Notes are kept: a column is added, nothing rebuilt.
ADDED_COLUMNS = {"files": "missing INTEGER NOT NULL DEFAULT 0", "forecasts": "known_at TEXT"}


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
    columns = {r["name"] for r in conn.execute("PRAGMA table_info(totals)")}
    if columns and "conflicts" not in columns:
        conn.execute("DROP TABLE totals")  # an older layout; it is rebuilt from events below
    conn.executescript(SCHEMA)
    for table, column in ADDED_COLUMNS.items():
        if column.split()[0] not in {r["name"] for r in conn.execute(f"PRAGMA table_info({table})")}:
            conn.execute(f"ALTER TABLE {table} ADD COLUMN {column}")
    if not conn.execute("SELECT 1 FROM totals LIMIT 1").fetchone():
        with conn:  # a database from before this table existed
            conn.execute(_FILL_TOTALS.format(where=""))
    return conn


_FILL_TOTALS = f"""
INSERT OR REPLACE INTO totals (added_at, iso3, n, conflicts, m3, m4, total)
SELECT added_at, iso3, COUNT(*), SUM(quad_class IN (3, 4)),
       SUM(CASE quad_class WHEN 3 THEN MIN(mentions, {MENTION_CAP}) ELSE 0 END),
       SUM(CASE quad_class WHEN 4 THEN MIN(mentions, {MENTION_CAP}) ELSE 0 END),
       SUM(MIN(mentions, {MENTION_CAP}))
FROM events {{where}} GROUP BY added_at, iso3
"""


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
        for added_at in {iso_utc(e.added_at) for e in events}:
            conn.execute(_FILL_TOTALS.format(where="WHERE added_at = ?"), (added_at,))
        conn.execute(
            "INSERT OR REPLACE INTO files (stamp, loaded_at) VALUES (?, ?)",
            (stamp, iso_utc(datetime.now(UTC))),
        )
    return inserted


def processed_stamps(conn: sqlite3.Connection) -> set[str]:
    """Stamps (YYYYMMDDHHMMSS) of every file already loaded or given up on."""
    return {r[0] for r in conn.execute("SELECT stamp FROM files")}


def prune(conn: sqlite3.Connection, now: datetime, days: int = 14) -> int:
    """Delete events added, and file markers stamped, more than `days` before `now`.

    Returns the number of events deleted.
    """
    cutoff = now - timedelta(days=days)
    with conn:
        deleted = conn.execute("DELETE FROM events WHERE added_at < ?", (iso_utc(cutoff),))
        conn.execute("DELETE FROM totals WHERE added_at < ?", (iso_utc(cutoff),))
        conn.execute(
            "DELETE FROM files WHERE stamp < ?", (cutoff.astimezone(UTC).strftime("%Y%m%d%H%M%S"),)
        )
    return deleted.rowcount


MAX_GAP = timedelta(hours=3)  # a hole longer than this ends the stretch of usable history
FILE_STEP = timedelta(minutes=15)


def reader(path: Path) -> sqlite3.Connection:
    """A short-lived connection, so requests never share the one ingest is using."""
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def coverage(conn: sqlite3.Connection) -> tuple[datetime | None, float, str | None]:
    """(time of the newest file, hours of unbroken history before it, when it was loaded).

    History ends at the first hole longer than MAX_GAP, so a week-old leftover from before
    the app was switched off does not count as something to compare against.
    """
    rows = conn.execute("SELECT stamp, loaded_at FROM files WHERE NOT missing ORDER BY stamp DESC").fetchall()
    if not rows:
        return None, 0.0, None
    times = [datetime.strptime(r["stamp"], "%Y%m%d%H%M%S").replace(tzinfo=UTC) for r in rows]
    oldest = times[0]
    for t in times[1:]:
        if oldest - t > MAX_GAP:
            break
        oldest = t
    hours = (times[0] - oldest + FILE_STEP).total_seconds() / 3600
    return times[0], round(hours, 1), max(r["loaded_at"] for r in rows)


WINDOWS = {"24h": timedelta(hours=24), "3d": timedelta(days=3), "7d": timedelta(days=7)}
# 14 days of retention holds two 7-day windows with nothing to spare, and the newest file is
# always some minutes old. Without this, the 7-day change would never appear.
COVERAGE_SLACK = timedelta(hours=1)


def window_start(conn: sqlite3.Connection, window: str) -> datetime:
    """Windows end at the newest file, not at the clock, so stored data still shows offline."""
    return (coverage(conn)[0] or datetime.now(UTC)) - WINDOWS[window]


def country_scores(conn: sqlite3.Connection, window: str, iso3: str | None = None) -> dict:
    """iso3 -> {score, change, events, conflicts} for every country with events in either window."""
    length = WINDOWS[window]
    _, hours, _ = coverage(conn)
    comparable = timedelta(hours=hours) + COVERAGE_SLACK >= 2 * length
    start = window_start(conn, window)
    rows = conn.execute(
        """SELECT iso3, added_at > :start AS current,
                  SUM(m3) AS m3, SUM(m4) AS m4, SUM(total) AS total, SUM(n) AS n,
                  SUM(conflicts) AS conflicts
           FROM totals WHERE added_at > :previous AND (:iso3 IS NULL OR iso3 = :iso3)
           GROUP BY iso3, current""",
        {"start": iso_utc(start), "previous": iso_utc(start - length), "iso3": iso3},
    )
    periods = {(r["iso3"], r["current"]): r for r in rows}

    def score(row: sqlite3.Row | None) -> float | None:
        return tension_score(row["m3"], row["m4"], row["total"], row["n"]) if row else None

    result = {}
    for code in {code for code, _ in periods}:
        now = periods.get((code, 1))
        current, before = score(now), score(periods.get((code, 0)))
        known = comparable and current is not None and before is not None
        result[code] = {
            "score": current,
            "change": round(current - before, 1) if known else None,
            "events": now["n"] if now else 0,
            "conflicts": now["conflicts"] if now else 0,
        }
    return result


EVENT_COLUMNS = (
    "id, added_at, iso3, category, actor1, actor2, place, lat, lon, mentions, url, "
    "actor1_iso3, actor2_iso3"
)


def _event(row: sqlite3.Row) -> dict:
    """An event as the API sends it, with the countries involved: who acted, then where."""
    event = dict(row)
    codes = [event.pop("actor1_iso3"), event.pop("actor2_iso3"), event["iso3"]]
    event["involved"] = [
        {k: country_info(c)[k] for k in ("iso3", "iso2", "name")} for c in dict.fromkeys(codes) if c
    ]
    return event


def _in(categories: list[str]) -> str:
    return f"category IN ({', '.join('?' * len(categories))})"


def located_events(
    conn: sqlite3.Connection, window: str, categories: list[str], limit: int
) -> list[dict]:
    """The most mentioned events that have a real location, not a country's center point."""
    rows = conn.execute(
        f"""SELECT {EVENT_COLUMNS} FROM events
            WHERE added_at > ? AND precise = 1 AND lat IS NOT NULL AND lon IS NOT NULL
              AND {_in(categories)}
            ORDER BY mentions DESC, id DESC LIMIT ?""",
        (iso_utc(window_start(conn, window)), *categories, limit),
    )
    return [_event(r) for r in rows]


def latest_events(conn: sqlite3.Connection, categories: list[str], limit: int) -> list[dict]:
    """Newest events first, one per article."""
    rows = conn.execute(
        f"""SELECT {EVENT_COLUMNS} FROM events WHERE {_in(categories)}
            ORDER BY added_at DESC, mentions DESC, id DESC""",
        categories,
    )
    found: dict[str, dict] = {}
    for r in rows:
        found.setdefault(r["url"], _event(r))
        if len(found) == limit:
            break
    return list(found.values())


def category_mix(conn: sqlite3.Connection, window: str, iso3: str) -> dict[str, int]:
    """Category -> number of events in the window; every category is present."""
    rows = conn.execute(
        "SELECT category, COUNT(*) FROM events WHERE iso3 = ? AND added_at > ? GROUP BY category",
        (iso3, iso_utc(window_start(conn, window))),
    )
    return {**dict.fromkeys(CATEGORY_LABELS, 0), **{r[0]: r[1] for r in rows}}


def top_events(
    conn: sqlite3.Connection, window: str, iso3: str, categories: list[str], limit: int = 15
) -> list[dict]:
    """The country's most mentioned events, one per article since one often yields several."""
    rows = conn.execute(
        # SQLite fills the bare columns from the row that holds MAX(mentions).
        f"""SELECT {EVENT_COLUMNS.replace("mentions", "MAX(mentions) AS mentions")} FROM events
            WHERE iso3 = ? AND added_at > ? AND {_in(categories)}
            GROUP BY url ORDER BY 10 DESC, id DESC LIMIT ?""",
        (iso3, iso_utc(window_start(conn, window)), *categories, limit),
    )
    return [_event(r) for r in rows]


MIN_PAIR_EVENTS = 5


def counterparts(conn: sqlite3.Connection, window: str, iso3: str) -> list[dict]:
    """Countries this one acted with, in either direction, most hostile first."""
    start = iso_utc(window_start(conn, window))
    rows = conn.execute(
        """SELECT other AS iso3, COUNT(*) AS events, AVG(goldstein) AS avg_goldstein FROM (
               SELECT actor2_iso3 AS other, goldstein FROM events
               WHERE actor1_iso3 = :iso3 AND added_at > :start
               UNION ALL
               SELECT actor1_iso3, goldstein FROM events
               WHERE actor2_iso3 = :iso3 AND added_at > :start
           ) WHERE other <> :iso3
           GROUP BY other HAVING COUNT(*) >= :min ORDER BY avg_goldstein, iso3""",
        {"iso3": iso3, "start": start, "min": MIN_PAIR_EVENTS},
    )
    return [dict(r) for r in rows]


def events_between(conn: sqlite3.Connection, a: str, b: str, limit: int) -> list[dict]:
    """The newest events where one acted on the other, one per article."""
    rows = conn.execute(
        # SQLite fills the bare columns from the row that holds MAX(added_at).
        f"""SELECT {EVENT_COLUMNS.replace("added_at", "MAX(added_at) AS added_at")} FROM (
                SELECT * FROM events WHERE actor1_iso3 = :a AND actor2_iso3 = :b
                UNION ALL
                SELECT * FROM events WHERE actor1_iso3 = :b AND actor2_iso3 = :a
            ) GROUP BY url ORDER BY 2 DESC, id DESC LIMIT :limit""",
        {"a": a, "b": b, "limit": limit},
    )
    return [_event(r) for r in rows]


def conflicts_near(
    conn: sqlite3.Connection, window: str, lat: float, lon: float, km: float
) -> tuple[int, list[dict]]:
    """How many conflict events are within `km`, and the three most mentioned, one per article."""
    # A box answered from the index narrows the rows cheaply; the real distance decides.
    tall = km / 111
    wide = tall / max(cos(radians(min(abs(lat) + tall, 89))), 0.01)
    rows = conn.execute(
        f"""SELECT {EVENT_COLUMNS} FROM events
            WHERE added_at > ? AND precise = 1 AND quad_class IN (3, 4) AND lat BETWEEN ? AND ?
              AND (abs(lon - ?) <= ? OR abs(lon - ?) >= ?)  -- the second is across the date line
            ORDER BY mentions DESC, id DESC""",
        (iso_utc(window_start(conn, window)), lat - tall, lat + tall,
         lon, wide, lon, 360 - wide),
    )
    near = [r for r in rows if distance_km(lat, lon, r["lat"], r["lon"]) <= km]
    articles: dict[str, sqlite3.Row] = {}
    for r in near:
        articles.setdefault(r["url"], r)
    return len(near), [_event(r) for r in list(articles.values())[:3]]


def cache_get(path: Path, key: str) -> tuple[Any, datetime] | None:
    """(value, fetched_at) or None."""
    with closing(reader(path)) as conn:
        row = conn.execute("SELECT value, fetched_at FROM cache WHERE key = ?", (key,)).fetchone()
    return (json.loads(row["value"]), datetime.fromisoformat(row["fetched_at"])) if row else None


def cache_put(path: Path, key: str, value: Any, fetched_at: datetime) -> None:
    with closing(reader(path)) as conn, conn:
        conn.execute(
            "INSERT OR REPLACE INTO cache (key, value, fetched_at) VALUES (?, ?, ?)",
            (key, json.dumps(value), iso_utc(fetched_at)),
        )


def give_up(conn: sqlite3.Connection, stamp: str) -> None:
    """Stop asking for a file that never came. It does not count as loaded."""
    with conn:
        conn.execute(
            "INSERT OR IGNORE INTO files (stamp, loaded_at, missing) VALUES (?, ?, 1)",
            (stamp, iso_utc(datetime.now(UTC))),
        )
