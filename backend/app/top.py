"""The few biggest stories of the day."""

from __future__ import annotations

import re
import sqlite3
from urllib.parse import unquote, urlsplit

from app.db import EVENT_COLUMNS, _event, iso_utc, window_start

CANDIDATES = 200
# Words that say nothing about which story it is.
_COMMON = frozenset(
    "about after again against amid article been before could from have html into just live more news over "
    "says said story than that their them then they this what when where which while will with world would your "
    "2025 2026 2027 2028 index national international politics latest update updates".split()
)


def words(url: str, title: str) -> set[str]:
    """What a story is about: the longer words of its headline and address."""
    try:
        path = unquote(urlsplit(url).path)
    except ValueError:
        path = ""
    return {w for w in re.findall(r"[^\W\d_]{4,}", f"{path} {title}".lower()) if w not in _COMMON}


def top_news(conn: sqlite3.Connection, limit: int = 3) -> list[dict]:
    """The most mentioned stories of the last 24 hours, each about something else.

    Many websites carry one agency report, so a story that shares a word with one already
    chosen is passed over, unless there is nothing else.
    """
    rows = conn.execute(
        # SQLite fills the bare columns from the row that holds MAX(mentions).
        f"""SELECT {EVENT_COLUMNS.replace("mentions", "MAX(mentions) AS mentions")} FROM events
            WHERE added_at > ? GROUP BY url ORDER BY 10 DESC, id DESC LIMIT ?""",
        (iso_utc(window_start(conn, "24h")), CANDIDATES),
    ).fetchall()
    titles = dict(conn.execute(
        f"SELECT url, title FROM articles WHERE url IN ({', '.join('?' * len(rows))})", [r["url"] for r in rows]
    ).fetchall())
    chosen, passed, seen = [], [], set()
    for r in rows:
        about = words(r["url"], titles.get(r["url"], ""))
        if len(chosen) < limit and not about & seen:
            chosen.append(r)
            seen |= about
        else:
            passed.append(r)
    return [_event(r) for r in (chosen + passed)[:limit]]
