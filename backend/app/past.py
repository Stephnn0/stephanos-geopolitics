"""The archive since 2020: one day a week from GDELT's daily files.

A weekly day is enough to compare years, and keeps the download to a seventh of the whole.
"""

from __future__ import annotations

import asyncio
import csv
import io
import json
import logging
import sqlite3
import zipfile
from collections import Counter, defaultdict
from collections.abc import Callable
from concurrent.futures import Executor
from datetime import UTC, date, datetime, timedelta

import httpx

from app.db import _event, iso_utc
from app.evidence import outlet
from app.gdelt import Event, parse_row
from app.people import people, towns
from app.scoring import MENTION_CAP, tension_score

log = logging.getLogger(__name__)

EVENTS_URL = "https://data.gdeltproject.org/events/{:%Y%m%d}.export.CSV.zip"
PEOPLE_URL = "https://data.gdeltproject.org/gkg/{:%Y%m%d}.gkg.csv.zip"
FIRST_DAY = date(2020, 1, 1)
STEP = timedelta(days=7)
PUBLISHED_AFTER = timedelta(days=2)
LATER = 3  # a day GDELT never published is replaced by one of the next three
MAX_PARALLEL = 4
PER_YEAR = 100  # events kept per country
PER_DAY = 10  # candidates from one day, so one bad week cannot fill a year
PEOPLE_PER_DAY = 20
PEOPLE_PER_EVENT = 6
OLD_COLUMNS = 58
PEOPLE_COLUMNS, PLACES, NAMES, EVENT_IDS = 11, 4, 5, 8


def sample_days(today: date) -> list[date]:
    last = today - PUBLISHED_AFTER
    return [FIRST_DAY + i * STEP for i in range((last - FIRST_DAY) // STEP + 1)]


def _lines(body: bytes) -> io.TextIOWrapper:
    zf = zipfile.ZipFile(io.BytesIO(body))
    return io.TextIOWrapper(zf.open(zf.namelist()[0]), encoding="utf-8", errors="replace", newline="\n")


def _modern(row: list[str]) -> list[str]:
    """The daily files lack three columns of the 15-minute ones, and the time of day."""
    return [*row[:39], "", *row[39:46], "", *row[46:53], "", *row[53:56], row[56] + "000000", row[57]]


def parse_events(body: bytes) -> list[Event]:
    """The same events the live feed would keep. Raises zipfile.BadZipFile for a corrupt archive."""
    rows = csv.reader(_lines(body), delimiter="\t", quoting=csv.QUOTE_NONE)
    found = (parse_row(_modern(r)) for r in rows if len(r) == OLD_COLUMNS and r[25] == "1")
    return [e for e in found if e]


def parse_people(body: bytes, countries: dict[int, str]) -> tuple[dict[str, Counter], dict[int, list[str]]]:
    """Stories naming each person, per country and per event. `countries` is event id -> country."""
    by_country: defaultdict[str, Counter] = defaultdict(Counter)
    by_event: defaultdict[int, Counter] = defaultdict(Counter)
    places: set[str] = set()  # of the whole day: a story can name a town without placing it
    for line in _lines(body):
        row = line.rstrip("\n").split("\t")
        if len(row) != PEOPLE_COLUMNS:
            continue
        places |= towns(row[PLACES])
        if not row[NAMES] or not row[EVENT_IDS]:
            continue
        ids = [i for i in map(int, filter(str.isdigit, row[EVENT_IDS].split(","))) if i in countries]
        if not ids:
            continue
        names = people(row[NAMES], row[PLACES])
        for iso3 in {countries[i] for i in ids}:
            by_country[iso3].update(names)
        for i in ids:
            by_event[i].update(names)
    for counts in (*by_country.values(), *by_event.values()):
        for name in [n for n in counts if n.lower() in places]:
            del counts[name]
    return dict(by_country), {i: [n for n, _ in c.most_common(PEOPLE_PER_EVENT)] for i, c in by_event.items()}


def _main_events(events: list[Event]) -> list[tuple[int, Event]]:
    """(place, event) for each country's most mentioned things of the day, each thing and story once."""
    taken: Counter = Counter()
    seen: set[tuple] = set()
    main = []
    for e in sorted(events, key=lambda e: (-e.mentions, e.id)):
        thing = (e.iso3, e.category, e.actor1, e.actor2, e.event_date)
        story = (e.iso3, e.url)
        if taken[e.iso3] == PER_DAY or thing in seen or story in seen:
            continue
        seen |= {thing, story}
        taken[e.iso3] += 1
        main.append((taken[e.iso3], e))
    return main


def _save(
    conn: sqlite3.Connection, day: date, file_day: date | None, events: list[Event],
    named: tuple[dict[str, Counter], dict[int, list[str]]] | None,
) -> None:
    """Store one day and trim its year, in one transaction."""
    by_country, by_event = named or ({}, {})
    totals: defaultdict[tuple[str, str], list[int]] = defaultdict(lambda: [0, 0, 0, 0])
    for e in events:
        t, weight = totals[e.iso3, e.category], min(e.mentions, MENTION_CAP)
        t[0] += 1
        t[1] += weight * (e.quad_class == 3)
        t[2] += weight * (e.quad_class == 4)
        t[3] += weight
    on = day.isoformat()
    with conn:
        conn.executemany(
            "INSERT OR REPLACE INTO past_totals VALUES (?, ?, ?, ?, ?, ?, ?)",
            [(iso3, on, category, *t) for (iso3, category), t in totals.items()],
        )
        conn.executemany(
            "INSERT OR REPLACE INTO past_people VALUES (?, ?, ?, ?)",
            [(iso3, on, name, n) for iso3, c in by_country.items() for name, n in c.most_common(PEOPLE_PER_DAY)],
        )
        conn.executemany(
            "INSERT OR REPLACE INTO past_events VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [(e.id, on, e.iso3, e.category, e.actor1, e.actor2, e.actor1_iso3, e.actor2_iso3, e.quad_class,
              e.goldstein, e.mentions, e.place, e.url, outlet(e.url), json.dumps(by_event.get(e.id, []), ensure_ascii=False), place)
             for place, e in _main_events(events)],
        )
        # Each week's first event, then each week's second, and so on, until the year is full.
        conn.execute(
            """DELETE FROM past_events WHERE id IN (
                   SELECT id FROM (
                       SELECT id, ROW_NUMBER() OVER (PARTITION BY iso3 ORDER BY place_in_day, mentions DESC, id) AS place
                       FROM past_events WHERE day BETWEEN ? AND ?
                   ) WHERE place > ?)""", (f"{day.year}-01-01", f"{day.year}-12-31", PER_YEAR),
        )
        conn.execute(
            "INSERT OR REPLACE INTO past_days VALUES (?, ?, ?, ?)",
            (on, file_day.isoformat() if file_day else None, int(named is not None), iso_utc(datetime.now(UTC))),
        )


async def _get(client: httpx.AsyncClient, url: str) -> bytes | None:
    """None if GDELT has no such file."""
    resp = await client.get(url)
    return None if resp.status_code == 404 else resp.raise_for_status().content


async def load_past(
    conn: sqlite3.Connection, client: httpx.AsyncClient, today: date, only_new: bool = False,
    progress: Callable[[int, int], None] = lambda done, total: None, pool: Executor | None = None,
) -> tuple[int, int]:
    """Load the days not stored yet; returns (loaded, failed). A failed day is tried again next time.

    With only_new, just the weeks after the newest stored one, and nothing if none is stored:
    the whole archive is a download of about 15 GB, so it is only fetched when asked for.
    Files are read in `pool`, or in a thread without one.
    """
    have = {r[0] for r in conn.execute("SELECT day FROM past_days")}
    wanted = [d for d in sample_days(today) if d.isoformat() not in have]
    if only_new:
        wanted = [d for d in wanted if have and d.isoformat() > max(have)]
    loop = asyncio.get_running_loop()
    slots, db_lock = asyncio.Semaphore(MAX_PARALLEL), asyncio.Lock()
    loaded = failed = 0

    async def load(day: date) -> None:
        nonlocal loaded, failed
        async with slots:
            try:
                for later in range(LATER + 1):
                    file_day = day + timedelta(days=later)
                    if body := await _get(client, EVENTS_URL.format(file_day)):
                        break
                else:
                    if today - day < STEP:
                        return  # perhaps only late
                    file_day = None
                events = await loop.run_in_executor(pool, parse_events, body) if body else []
                named = None
                if file_day and (body := await _get(client, PEOPLE_URL.format(file_day))):
                    named = await loop.run_in_executor(pool, parse_people, body, {e.id: e.iso3 for e in events})
            except (httpx.HTTPError, zipfile.BadZipFile) as exc:
                log.warning("archive day %s failed: %r", day, exc)
                failed += 1
                return
            async with db_lock:
                await asyncio.to_thread(_save, conn, day, file_day, events, named)
            loaded += 1
            progress(loaded, len(wanted))

    await asyncio.gather(*(load(day) for day in reversed(wanted)))
    return loaded, failed


_SUMS = """SUM(n) AS events, SUM(CASE WHEN category <> 'cooperation' THEN n ELSE 0 END) AS conflicts,
           SUM(m3) AS m3, SUM(m4) AS m4, SUM(total) AS total"""


def _by_period(conn: sqlite3.Connection, iso3: str, length: int) -> dict[str, dict]:
    """Year (length 4) or month (length 7) -> counts and tension."""
    return {
        r["period"]: {
            "events": r["events"], "conflicts": r["conflicts"],
            "score": tension_score(r["m3"], r["m4"], r["total"], r["events"]),
        }
        for r in conn.execute(
            f"SELECT substr(day, 1, {length}) AS period, {_SUMS} FROM past_totals WHERE iso3 = ? GROUP BY period ORDER BY period",
            (iso3,),
        )
    }


def overview(conn: sqlite3.Connection, iso3: str) -> dict:
    """Every year, and every month without gaps: tension, and bad and good events on an average day read."""
    years, months = _by_period(conn, iso3, 4), _by_period(conn, iso3, 7)
    read = dict(conn.execute("SELECT substr(day, 1, 7), COUNT(*) FROM past_days WHERE file_day IS NOT NULL GROUP BY 1").fetchall())
    every = []
    if months:
        (y, m), last = map(int, min(months).split("-")), max(months)
        while (name := f"{y}-{m:02}") <= last:
            found, days = months.get(name, {"score": None, "events": 0, "conflicts": 0}), read.get(name)
            every.append({
                "month": name, "score": found["score"],
                "bad": round(found["conflicts"] / days) if days else None,
                "good": round((found["events"] - found["conflicts"]) / days) if days else None,
            })
            y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return {"years": [{"year": int(y), **v} for y, v in years.items()], "months": every}


def one_year(conn: sqlite3.Connection, iso3: str, year: int, most: int = 10) -> dict:
    """The kept events of a year, who was named in the most weeks, and which websites reported."""
    span = (iso3, f"{year}-01-01", f"{year}-12-31")
    where = "WHERE iso3 = ? AND day BETWEEN ? AND ?"
    events = [_event(r) for r in conn.execute(f"SELECT * FROM past_events {where} ORDER BY place_in_day, mentions DESC, id", span)]
    keep = ("id", "day", "iso3", "category", "actor1", "actor2", "place", "mentions", "url", "involved")
    return {
        "events": [{**{k: e[k] for k in keep}, "people": json.loads(e["people"])} for e in events],
        "people": [dict(r) for r in conn.execute(
            f"""SELECT name, COUNT(*) AS weeks, SUM(n) AS stories FROM past_people {where}
                GROUP BY name ORDER BY weeks DESC, stories DESC, name LIMIT ?""", (*span, most))],
        "websites": [dict(r) for r in conn.execute(
            f"SELECT domain, COUNT(*) AS events FROM past_events {where} GROUP BY domain ORDER BY events DESC, domain LIMIT ?",
            (*span, most))],
    }
