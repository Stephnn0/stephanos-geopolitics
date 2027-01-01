"""Asking Wikidata a list of questions, a few at a time, and keeping the answers in a folder."""

from __future__ import annotations

import csv
import io
import re
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import httpx

SPARQL = "https://query.wikidata.org/sparql"
AGENT = {"User-Agent": "geo-tracker-build/1.0", "Accept": "text/csv"}
AT_ONCE = 4
TRIES = 3


def ask(client: httpx.Client, query: str) -> str:
    for attempt in range(TRIES):
        try:
            resp = client.post(SPARQL, data={"query": query})
            text = resp.raise_for_status().text
            if "TimeoutException" in text:  # it can come after the first rows
                raise ValueError("Wikidata ran out of time")
            return text
        except (httpx.HTTPError, ValueError):
            if attempt == TRIES - 1:
                raise
            time.sleep(5 * (attempt + 1))
    raise AssertionError


def answers(queries: dict[str, str], folder: Path) -> dict[str, list[dict[str, str]]]:
    """Rows by name of the question. What is in the folder already is not asked again."""
    with httpx.Client(headers=AGENT, timeout=90) as client, ThreadPoolExecutor(AT_ONCE) as pool:
        def one(name: str) -> None:
            path = folder / f"{name}.csv"
            if not path.exists():
                path.write_text(ask(client, queries[name]), encoding="utf-8")
        list(pool.map(one, queries))
    return {name: list(csv.DictReader(io.StringIO((folder / f"{name}.csv").read_text(encoding="utf-8")))) for name in queries}


def point(text: str) -> tuple[float, float] | None:
    """(lat, lon) from "Point(lon lat)"."""
    at = re.fullmatch(r"Point\((\S+) (\S+)\)", text or "")
    return (float(at[2]), float(at[1])) if at else None
