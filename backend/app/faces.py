"""Free photos of the people the app names, found on Wikipedia and Wikimedia Commons once and kept.

A name is only matched to a Wikipedia article with exactly that title, about a person who lived in this century.
"""

from __future__ import annotations

import asyncio
import html
import logging
import re
import sqlite3
from datetime import UTC, datetime, timedelta
from urllib.parse import urlsplit

import httpx

from app.db import iso_utc
from app.outlets import SPARQL, logo_type

log = logging.getLogger(__name__)

WIKIPEDIA = "https://en.wikipedia.org/w/api.php"
COMMONS = "https://commons.wikimedia.org/w/api.php"
WIDTH = 250  # one of the sizes Wikimedia keeps ready
LARGEST = 300_000  # bytes
AT_ONCE = 4
BATCH = 50  # the most titles Wikipedia answers at a time
KEEP = timedelta(days=60)
KEEP_MISSING = timedelta(days=14)
LIVED = "2000"  # an older namesake is not who the news is about
_PEOPLE = """SELECT ?p ?file ?died WHERE {{ VALUES ?p {{ {ids} }} ?p wdt:P31 wd:Q5; wdt:P18 ?file. OPTIONAL {{ ?p wdt:P570 ?died }} }}"""
_lock = asyncio.Lock()


def _text(value: str) -> str:
    """Commons writes the author as HTML."""
    return " ".join(html.unescape(re.sub(r"<[^>]*>", " ", value)).split())[:120]


async def _items(client: httpx.AsyncClient, names: list[str]) -> dict[str, str]:
    """Name -> Wikidata id of the article with that title."""
    resp = await client.get(WIKIPEDIA, params={
        "action": "query", "format": "json", "formatversion": 2, "redirects": 1, "prop": "pageprops",
        "ppprop": "wikibase_item|disambiguation", "titles": "|".join(names),
    })
    query = resp.raise_for_status().json()["query"]
    pages = {p["title"]: p.get("pageprops", {}) for p in query["pages"]}
    leads = {step["from"]: step["to"] for key in ("normalized", "redirects") for step in query.get(key, [])}
    items = {}
    for name in names:
        title = name
        for _ in range(3):
            title = leads.get(title, title)
        props = pages.get(title, {})
        if "wikibase_item" in props and "disambiguation" not in props:
            items[name] = props["wikibase_item"]
    return items


async def _files(client: httpx.AsyncClient, ids: set[str]) -> dict[str, str]:
    """Wikidata id -> file on Commons, for the ids that are people."""
    if not ids:
        return {}
    resp = await client.post(
        SPARQL, data={"query": _PEOPLE.format(ids=" ".join(f"wd:{i}" for i in sorted(ids)))}, headers={"Accept": "application/sparql-results+json"},
    )
    files: dict[str, str] = {}
    for r in resp.raise_for_status().json()["results"]["bindings"]:
        if r.get("died", {}).get("value", "9999") >= LIVED:
            name = httpx.URL(r["file"]["value"]).path.rsplit("/", 1)[-1]
            files.setdefault(r["p"]["value"].rsplit("/", 1)[-1], name.replace("_", " "))
    return files


async def _pictures(client: httpx.AsyncClient, files: set[str]) -> dict[str, dict]:
    """File -> small picture, its page, and who made it under which licence."""
    if not files:
        return {}
    resp = await client.get(COMMONS, params={
        "action": "query", "format": "json", "formatversion": 2, "prop": "imageinfo", "iiprop": "url|extmetadata", "iiurlwidth": WIDTH,
        "iiextmetadatafilter": "Artist|LicenseShortName|LicenseUrl", "titles": "|".join(f"File:{f}" for f in sorted(files)),
    })
    found = {}
    for page in resp.raise_for_status().json()["query"]["pages"]:
        for info in page.get("imageinfo", [])[:1]:
            meta = {k: _text(v["value"]) for k, v in info.get("extmetadata", {}).items() if isinstance(v.get("value"), str)}
            found[page["title"].removeprefix("File:")] = {
                "url": info.get("thumburl") or info["url"], "page": info["descriptionurl"],
                "author": meta.get("Artist") or None, "license": meta.get("LicenseShortName") or None,
            }
    return found


async def _body(client: httpx.AsyncClient, url: str) -> bytes | None:
    host = urlsplit(url).hostname or ""
    if not url.startswith("https://") or not host.endswith(".wikimedia.org"):
        return None
    body = (await client.get(url, timeout=20)).raise_for_status().content
    return body if len(body) <= LARGEST and logo_type(body) else None


async def _find(client: httpx.AsyncClient, people: dict[str, str | None]) -> dict[str, tuple[bytes, dict]]:
    """Name -> photo and credit. `people` gives the Wikidata id where it is known."""
    unknown = [n for n, item in people.items() if not item and "|" not in n]
    items = {n: i for n, i in people.items() if i}
    if unknown:
        items |= await _items(client, unknown)
    files = await _files(client, set(items.values()))
    pictures = await _pictures(client, {files[i] for i in items.values() if i in files})
    limit = asyncio.Semaphore(AT_ONCE)

    async def one(name: str) -> tuple[str, bytes | None, dict | None]:
        picture = pictures.get(files.get(items.get(name, ""), ""))
        if not picture:
            return name, None, None
        async with limit:
            return name, await _body(client, picture["url"]), picture

    return {n: (body, picture) for n, body, picture in await asyncio.gather(*map(one, people)) if body and picture}


def _saved(conn: sqlite3.Connection, names: list[str]) -> dict[str, sqlite3.Row]:
    marks = ", ".join("?" * len(names))
    rows = conn.execute(f"SELECT name, body IS NOT NULL AS has, author, license, page, fetched_at FROM faces WHERE name IN ({marks})", names)
    return {r["name"]: r for r in rows}


async def faces(conn: sqlite3.Connection, client: httpx.AsyncClient, people: dict[str, str | None]) -> dict[str, dict]:
    """Name -> credit, for those with a photo. New ones are looked up first; a failure is tried again next time."""
    names = list(people)
    async with _lock:
        now = datetime.now(UTC)
        saved = _saved(conn, names)
        due = [n for n in names if n not in saved
               or now - datetime.fromisoformat(saved[n]["fetched_at"]) > (KEEP if saved[n]["has"] else KEEP_MISSING)]
        if due:
            try:
                found = await _find(client, {n: people[n] for n in due[:BATCH]})
            except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
                log.warning("looking up photos failed: %r", exc)
            else:
                nothing = (None, {"author": None, "license": None, "page": None})
                rows = [(n, *found.get(n, nothing)) for n in due[:BATCH]]
                with conn:
                    conn.executemany(
                        "INSERT OR REPLACE INTO faces VALUES (?, ?, ?, ?, ?, ?)",
                        [(n, body, p["author"], p["license"], p["page"], iso_utc(now)) for n, body, p in rows],
                    )
                saved = _saved(conn, names)
    return {n: {k: saved[n][k] for k in ("author", "license", "page")} for n in names if n in saved and saved[n]["has"]}


def face(conn: sqlite3.Connection, name: str) -> bytes | None:
    """A photo already looked up. Never asks the network."""
    row = conn.execute("SELECT body FROM faces WHERE name = ?", (name,)).fetchone()
    return row["body"] if row else None
