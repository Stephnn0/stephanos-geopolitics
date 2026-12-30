"""Headlines and reporters of the stories in the app, from GDELT's article files."""

from __future__ import annotations

import asyncio
import html
import io
import logging
import re
import sqlite3
import zipfile
from collections.abc import Container
from datetime import UTC, date, datetime, timedelta

import httpx

from app.bylines import reporters
from app.db import iso_utc
from app.evidence import outlet
from app.people import missed, people

log = logging.getLogger(__name__)

URL = "https://data.gdeltproject.org/gdeltv2/{}.gkg.csv.zip"
LOOKBACK = timedelta(hours=12)  # these files are about 5 MB each, so gaps are filled only this far back
MAX_PARALLEL = 4
N_COLUMNS, ADDRESS, PLACES, PEOPLE, ALL_NAMES, EXTRAS = 27, 4, 9, 11, 23, 26
PEOPLE_A_DAY = 20  # per country, once the day is over
MOST = 100
# Sites credit each other in the author field: "Al Jazeera" is not a person.
_PEOPLE = "name COLLATE NOCASE NOT IN (SELECT name FROM outlet_names WHERE name IS NOT NULL)"
_AUTHORS = re.compile(r"<PAGE_AUTHORS>(.*?)</PAGE_AUTHORS>")
_TITLE = re.compile(r"<PAGE_TITLE>(.*?)</PAGE_TITLE>")

Article = tuple[str, str, list[str], list[str]]  # address, headline, reporters, people in the story


def parse_articles_zip(data: bytes, wanted: Container[str]) -> list[Article]:
    """The wanted addresses in one file. Raises zipfile.BadZipFile for a corrupt archive."""
    with zipfile.ZipFile(io.BytesIO(data)) as zf, zf.open(zf.namelist()[0]) as f:
        found = []
        for line in io.TextIOWrapper(f, encoding="utf-8", errors="replace", newline="\n"):
            row = line.rstrip("\n").split("\t")
            if len(row) != N_COLUMNS or row[ADDRESS] not in wanted:
                continue
            authors, title = _AUTHORS.search(row[EXTRAS]), _TITLE.search(row[EXTRAS])
            writers = reporters(authors[1], outlet(row[ADDRESS])) if authors else []
            headline = html.unescape(title[1]).strip() if title else ""
            found.append((row[ADDRESS], headline, writers, [*people(row[PEOPLE], row[PLACES]), *missed(row[ALL_NAMES])]))
        return found


def _waiting(conn: sqlite3.Connection) -> list[str]:
    """Stamps whose events are loaded and whose articles are not, newest first."""
    newest = conn.execute("SELECT MAX(stamp) FROM files WHERE NOT missing").fetchone()[0]
    if newest is None:
        return []
    since = (datetime.strptime(newest, "%Y%m%d%H%M%S") - LOOKBACK).strftime("%Y%m%d%H%M%S")
    return [r[0] for r in conn.execute(
        """SELECT stamp FROM files WHERE NOT missing AND stamp > ?
           AND stamp NOT IN (SELECT stamp FROM article_files) ORDER BY stamp DESC""", (since,)
    )]


def _addresses(conn: sqlite3.Connection, added_at: str) -> dict[str, set[str]]:
    """Address -> the countries its events are in."""
    found: dict[str, set[str]] = {}
    for url, iso3 in conn.execute("SELECT DISTINCT url, iso3 FROM events WHERE added_at = ?", (added_at,)):
        found.setdefault(url, set()).add(iso3)
    return found


def save_articles(conn: sqlite3.Connection, stamp: str, added_at: str, articles: list[Article]) -> None:
    """Store a file's articles and add them to the daily counts, in one transaction."""
    countries = _addresses(conn, added_at)
    with conn:
        for url, title, writers, named in articles:
            new = conn.execute(
                "INSERT OR IGNORE INTO articles VALUES (?, ?, ?, ?)", (url, added_at, outlet(url), title)
            ).rowcount
            for name in writers if new else ():
                conn.execute("INSERT INTO bylines VALUES (?, ?)", (url, name))
                conn.execute(
                    """INSERT INTO daily_reporter VALUES (?, ?, ?, 1)
                       ON CONFLICT DO UPDATE SET n = n + 1""", (added_at[:10], name, outlet(url)),
                )
            if new:
                conn.executemany(
                    """INSERT INTO daily_person VALUES (?, ?, ?, 1)
                       ON CONFLICT DO UPDATE SET n = n + 1""",
                    [(iso3, added_at[:10], name) for iso3 in countries.get(url, ()) for name in named],
                )
        conn.execute("INSERT INTO article_files VALUES (?)", (stamp,))


async def sync_articles(conn: sqlite3.Connection, client: httpx.AsyncClient) -> None:
    """Load the waiting files. One that fails stays waiting for the next round."""
    downloads, db_lock = asyncio.Semaphore(MAX_PARALLEL), asyncio.Lock()

    async def load(stamp: str) -> None:
        added_at = iso_utc(datetime.strptime(stamp, "%Y%m%d%H%M%S").replace(tzinfo=UTC))
        async with downloads:
            try:
                resp = await client.get(URL.format(stamp))
                if resp.status_code == 404:
                    return
                body = resp.raise_for_status().content
                async with db_lock:
                    wanted = await asyncio.to_thread(_addresses, conn, added_at)
                articles = await asyncio.to_thread(parse_articles_zip, body, wanted)
            except (httpx.HTTPError, zipfile.BadZipFile) as exc:
                log.warning("article file %s failed: %r", stamp, exc)
                return
        async with db_lock:
            await asyncio.to_thread(save_articles, conn, stamp, added_at, articles)

    await asyncio.gather(*(load(stamp) for stamp in await asyncio.to_thread(_waiting, conn)))


def prune_articles(conn: sqlite3.Connection, now: datetime, days: int) -> None:
    """Forget old headlines and who wrote them. The daily counts stay."""
    cutoff = now.astimezone(UTC) - timedelta(days=days)
    with conn:
        conn.execute("DELETE FROM bylines WHERE url IN (SELECT url FROM articles WHERE added_at < ?)", (iso_utc(cutoff),))
        conn.execute("DELETE FROM articles WHERE added_at < ?", (iso_utc(cutoff),))
        conn.execute("DELETE FROM article_files WHERE stamp < ?", (cutoff.strftime("%Y%m%d%H%M%S"),))


def trim_people(conn: sqlite3.Connection, now: datetime) -> None:
    """Of each finished day, keep the people named most in each country."""
    with conn:
        conn.execute(
            """DELETE FROM daily_person WHERE (iso3, day, name) IN (
                   SELECT iso3, day, name FROM (
                       SELECT iso3, day, name, ROW_NUMBER() OVER (PARTITION BY iso3, day ORDER BY n DESC, name) AS place
                       FROM daily_person WHERE day < ?
                   ) WHERE place > ?)""", (now.astimezone(UTC).date().isoformat(), PEOPLE_A_DAY),
        )


def people_now(conn: sqlite3.Connection, iso3: str, days: int = 7, limit: int = 10) -> list[dict]:
    """People named in the newest stories about a country: on the most days, then the most often."""
    newest = conn.execute("SELECT MAX(day) FROM daily_person").fetchone()[0]
    if newest is None:
        return []
    since = (date.fromisoformat(newest) - timedelta(days=days - 1)).isoformat()
    return [dict(r) for r in conn.execute(
        """SELECT name, COUNT(*) AS days, SUM(n) AS stories FROM daily_person
           WHERE iso3 = ? AND day >= ? GROUP BY name ORDER BY days DESC, stories DESC, name LIMIT ?""", (iso3, since, limit),
    )]


def first_day(conn: sqlite3.Connection, days: int) -> str:
    """The first day of a period that ends on the newest day stored."""
    newest = conn.execute("SELECT MAX(day) FROM daily_outlet").fetchone()[0]
    return (date.fromisoformat(newest) - timedelta(days=days - 1)).isoformat() if newest else ""


def top_outlets(conn: sqlite3.Connection, days: int) -> list[dict]:
    """Websites with the most articles about events in the app."""
    return [dict(r) for r in conn.execute(
        """SELECT o.domain, o.stories, COALESCE(r.reporters, 0) AS reporters
           FROM (SELECT domain, SUM(n) AS stories FROM daily_outlet WHERE day >= ?1 GROUP BY domain) o
           LEFT JOIN (SELECT domain, COUNT(DISTINCT name) AS reporters FROM daily_reporter
                      WHERE day >= ?1 GROUP BY domain) r USING (domain)
           ORDER BY o.stories DESC, o.domain LIMIT ?2""", (first_day(conn, days), MOST),
    )]


def top_reporters(conn: sqlite3.Connection, days: int) -> list[dict]:
    """People named on the most articles, with where they appeared, most often first."""
    since = first_day(conn, days)
    top = conn.execute(
        f"""SELECT name, SUM(n) AS stories FROM daily_reporter WHERE day >= ? AND {_PEOPLE}
           GROUP BY name ORDER BY stories DESC, name LIMIT ?""", (since, MOST),
    ).fetchall()
    places: dict[str, list[str]] = {r["name"]: [] for r in top}
    marks = ", ".join("?" * len(places))
    for r in conn.execute(
        f"""SELECT name, domain FROM daily_reporter WHERE day >= ? AND name IN ({marks})
            GROUP BY name, domain ORDER BY SUM(n) DESC, domain""", (since, *places),
    ):
        places[r["name"]].append(r["domain"])
    return [{**dict(r), "outlets": places[r["name"]]} for r in top]


def totals(conn: sqlite3.Connection, days: int) -> dict:
    since = first_day(conn, days)
    stories, outlets = conn.execute(
        "SELECT COALESCE(SUM(n), 0), COUNT(DISTINCT domain) FROM daily_outlet WHERE day >= ?", (since,)
    ).fetchone()
    people = conn.execute(
        f"SELECT COUNT(DISTINCT name) FROM daily_reporter WHERE day >= ? AND {_PEOPLE}", (since,)
    ).fetchone()[0]
    named = conn.execute(
        "SELECT AVG(EXISTS (SELECT 1 FROM bylines b WHERE b.url = a.url)) FROM articles a"
    ).fetchone()[0]
    return {
        "stories": stories, "outlet_count": outlets, "reporter_count": people,
        "named": named,  # share of stored articles that name a person
        "reporters_since": conn.execute("SELECT MIN(day) FROM daily_reporter").fetchone()[0],
    }


def stories(
    conn: sqlite3.Connection, reporter: str | None = None, outlet: str | None = None, limit: int = 10
) -> list[dict]:
    """The newest articles by one person or website, while their headlines are kept."""
    where, value = ("url IN (SELECT url FROM bylines WHERE name = ?)", reporter) if reporter else ("domain = ?", outlet)
    return [dict(r) for r in conn.execute(
        f"""SELECT url, title, domain, added_at FROM articles
            WHERE {where} AND title <> '' ORDER BY added_at DESC, url LIMIT ?""", (value, limit),
    )]
