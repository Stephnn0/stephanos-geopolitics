"""One story for each country: the news that travels around the globe."""

from __future__ import annotations

import re
import sqlite3

from app.countries import country_info
from app.db import iso_utc, window_start

NAMED = 3  # a headline with the country's name counts as if this many times more mentioned


def best_story(country: str, stories: list[dict], told: set[str]) -> dict | None:
    """The most mentioned story, favouring headlines that name the country: GDELT misplaces some."""
    fresh = [s for s in stories if s["url"] not in told]
    return max(
        fresh, default=None,
        key=lambda s: s["mentions"] * (NAMED if country.lower() in s["title"].lower() else 1),
    )


def around(conn: sqlite3.Connection) -> list[dict]:
    """A story of the last 24 hours per country, no story twice, countries with the most stories first."""
    by_country: dict[str, list[dict]] = {}
    for r in conn.execute(
        """SELECT e.iso3, MAX(e.id) AS id, e.url, MAX(e.mentions) AS mentions, a.title
           FROM events e JOIN articles a ON a.url = e.url AND a.title <> ''
           WHERE e.added_at > ? GROUP BY e.iso3, e.url ORDER BY mentions DESC, id DESC""",
        (iso_utc(window_start(conn, "24h")),),
    ):
        by_country.setdefault(r["iso3"], []).append(dict(r))
    told: set[str] = set()
    found = []
    for iso3, stories in sorted(by_country.items(), key=lambda c: (-len(c[1]), c[0])):
        info = country_info(iso3)
        if story := best_story(info["name"], stories, told):
            told.add(story["url"])
            title = re.sub(r"\s+\|[^|]*$", "", story["title"])  # the website's name
            found.append({**{k: info[k] for k in ("iso3", "iso2", "name")}, "id": story["id"], "url": story["url"], "title": title})
    return found
