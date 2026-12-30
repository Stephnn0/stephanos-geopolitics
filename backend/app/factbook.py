"""Slow facts about each country, from the last edition of the CIA World Factbook."""

import json
from functools import cache
from pathlib import Path

PATH = Path(__file__).parent / "data" / "factbook.json"
AS_OF = "2026-01-22"  # its last update; the site closed on 2026-02-04

# The eight things geopolitics is made of. The app's path, rankings and country pages all use them.
BLOCKS = [
    "geography", "power", "economics", "security", "resources", "technology", "history", "relations",
]


@cache
def _all() -> dict[str, dict]:
    return json.loads(PATH.read_text(encoding="utf-8"))


def about(iso3: str) -> dict | None:
    """{long_name, government, capital, founded, background, leaders_page, blocks}, or None."""
    return _all().get(iso3)
