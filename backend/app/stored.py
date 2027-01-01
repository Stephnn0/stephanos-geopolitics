"""What is known about each country and stored with the app: places, technology companies and history.

Made by scripts/build_places.py, build_companies.py and build_timeline.py.
"""

import json
from functools import cache
from pathlib import Path
from urllib.parse import urlsplit

DATA = Path(__file__).parent / "data"


@cache
def stored(name: str) -> dict:
    """iso3 -> what is stored about it, in app/data/{name}.json."""
    return json.loads((DATA / f"{name}.json").read_text(encoding="utf-8"))


def places(iso3: str) -> dict:
    """Largest cities as [lat, lon, name, people, is capital], and peaks as [lat, lon, name, meters]."""
    return stored("places").get(iso3, {"cities": [], "peaks": []})


def companies(iso3: str) -> list[dict]:
    """Best known first: name, field, since, domain, revenue in US$ and its year, staff and its year."""
    return stored("companies").get(iso3, [])


def timeline(iso3: str) -> list[dict]:
    """Oldest first: name, kind, start, end, about, and fame (how many Wikipedias describe it)."""
    return stored("timeline").get(iso3, [])


@cache
def company_sites() -> frozenset[str]:
    """Domains of the stored companies, whose logos the page shows."""
    return frozenset(c["domain"] for list_ in stored("companies").values() for c in list_ if c["domain"])


def domain_of(url: str) -> str | None:
    host = (urlsplit(url).hostname or "").lower()
    return host.removeprefix("www.") or None
