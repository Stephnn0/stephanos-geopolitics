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


def _structure(system: dict) -> str | None:
    if system["kind"] == "territory":
        return None
    return "federal" if system["federal"] else "unitary"


# What the globe can sort countries by: key -> the group of one government, or None.
# Every key here has its name, groups and colors in frontend/src/globe/filters.ts.
TRAITS = {"system": lambda s: s["kind"], "structure": _structure}


@cache
def traits() -> dict[str, dict[str, str]]:
    """The groups each country belongs to, by trait. Only countries with a government."""
    return {
        iso3: {key: group for key, of in TRAITS.items() if (group := of(system))}
        for iso3, country in _all().items()
        if (system := country.get("system"))
    }
