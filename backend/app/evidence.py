"""How widely a story is reported: a first check on machine-read news, not proof."""

from __future__ import annotations

import re
import sqlite3
from collections import defaultdict
from urllib.parse import urlsplit

# Same place, day and kind of event, between the same two countries in either order. When a
# country is missing the names and the place must match too, or any two domestic events would.
_SAME_STORY = """
SELECT e.id, o.url FROM events e JOIN events o INDEXED BY events_story
  ON o.iso3 = e.iso3 AND o.event_date = e.event_date
 AND substr(o.event_code, 1, 2) = substr(e.event_code, 1, 2)
 AND o.actor1_iso3 IS e.{first} AND o.actor2_iso3 IS e.{second}
 AND ((e.actor1_iso3 IS NOT NULL AND e.actor2_iso3 IS NOT NULL)
      OR (o.place = e.place AND o.actor1 = e.actor1 AND o.actor2 = e.actor2))
WHERE e.id IN ({ids})
"""


_FRONT = re.compile(r"^(www\d?|m|amp|mobile)\.(?=.*\.)")  # versions of one website


def outlet(url: str) -> str:
    """The website an address belongs to."""
    try:
        return _FRONT.sub("", urlsplit(url).hostname or url)
    except ValueError:  # a malformed address still counts as its own source
        return url


def outlets(conn: sqlite3.Connection, event_ids: list[int]) -> dict[int, int]:
    """Event id -> number of different web domains reporting the same story."""
    found: defaultdict[int, set[str]] = defaultdict(set)
    ids = ", ".join("?" * len(event_ids))
    for first, second in (("actor1_iso3", "actor2_iso3"), ("actor2_iso3", "actor1_iso3")):
        for row in conn.execute(_SAME_STORY.format(first=first, second=second, ids=ids), event_ids):
            found[row[0]].add(outlet(row[1]))
    return {i: len(domains) for i, domains in found.items()}


def with_outlets(conn: sqlite3.Connection, events: list[dict]) -> list[dict]:
    """The same events, each with its `outlets` count."""
    counts = outlets(conn, [e["id"] for e in events])
    return [{**e, "outlets": counts[e["id"]]} for e in events]
