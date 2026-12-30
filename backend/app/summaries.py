"""A story's own short description, as its website publishes it for search engines and shared links."""

from __future__ import annotations

import asyncio
import ipaddress
import logging
import re
import socket
import sqlite3
from datetime import UTC, datetime, timedelta
from html.parser import HTMLParser

import httpx

from app.db import iso_utc

log = logging.getLogger(__name__)

LONGEST = 320  # characters: a short paragraph
SHORTEST = 40  # less than this is a slogan or a section name
LARGEST = 600_000  # bytes read of a page; the description is near the top
SECONDS = 8  # for one page, redirects included
HOPS = 4
MAX_PARALLEL = 8
RETRY = timedelta(days=1)  # a page that gave nothing is asked again after this
MOST = 40  # stories in one request

_TITLES = ("og:title", "twitter:title")
_TEXTS = ("og:description", "description", "twitter:description")


class _Head(HTMLParser):
    """Collects the meta tags and the title. Scripts and markup in the page are never kept."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.meta: dict[str, str] = {}
        self.title = ""
        self._in_title = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self._in_title = tag == "title" and not self.title
        if tag == "meta":
            a = dict(attrs)
            name = (a.get("property") or a.get("name") or "").lower()
            if text := _clean(a.get("content") or ""):
                self.meta.setdefault(name, text)

    def handle_endtag(self, tag: str) -> None:
        self._in_title = False

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self.title += data


def _clean(text: str) -> str:
    return " ".join(re.sub(r"<[^>]*>", " ", text).split())


def shorten(text: str, most: int = LONGEST) -> str:
    """Whole sentences if they fit, else whole words."""
    return text if len(text) <= most else _end(text[:most])


def _end(start: str) -> str:
    """The start of a longer text, ended where it can be."""
    end = max(start.rfind(mark) for mark in (". ", "! ", "? "))
    return start[: end + 1] if end > len(start) / 3 else start.rsplit(" ", 1)[0].rstrip(",;:.") + "…"


def parse_summary(page: str) -> tuple[str | None, str | None]:
    """(headline, description) of a page, each None if it does not say."""
    head = _Head()
    head.feed(page)
    title = next((head.meta[k] for k in _TITLES if k in head.meta), None) or _clean(head.title) or None
    texts = (head.meta[k] for k in _TEXTS if k in head.meta)
    text = next((t for t in texts if len(t) >= SHORTEST and t != title), None)
    if text and text[-1] not in ".!?…\"'”’)":
        text = _end(text)  # many sites cut theirs off in the middle of a word
    return title and shorten(re.sub(r"\s+\|[^|]*$", "", title)), text and shorten(text)


async def is_public(host: str) -> bool:
    """False for this computer and the home network: a link in the news must not lead there."""
    try:
        found = await asyncio.get_running_loop().getaddrinfo(host, None, type=socket.SOCK_STREAM)
    except (OSError, UnicodeError):
        return False
    return bool(found) and all(ipaddress.ip_address(a[4][0].split("%")[0]).is_global for a in found)


async def fetch_page(client: httpx.AsyncClient, url: str) -> str | None:
    """The start of a web page. None if it is refused, not a page, or not on the public web."""
    for _ in range(HOPS):
        where = httpx.URL(url)
        if where.scheme not in ("http", "https") or where.port or not await is_public(where.host):
            return None
        async with client.stream("GET", where, follow_redirects=False, headers={"Accept": "text/html"}) as resp:
            if resp.next_request:
                url = str(resp.next_request.url)
                continue
            if resp.status_code != 200 or "html" not in resp.headers.get("content-type", ""):
                return None
            body = b""
            async for part in resp.aiter_bytes():
                body += part
                if len(body) >= LARGEST:
                    break
            declared = re.search(rb"<meta[^>]+charset=[\"']?([\w-]+)", body[:4096], re.I)
            charset = resp.charset_encoding or (declared[1].decode() if declared else "utf-8")
            try:
                return body.decode(charset, "replace")
            except LookupError:
                return body.decode("utf-8", "replace")
    return None


async def add_summaries(conn: sqlite3.Connection, client: httpx.AsyncClient, urls: list[str]) -> None:
    """Fetch and store the descriptions that are missing. One slow or broken website stops no other."""
    since = iso_utc(datetime.now(UTC) - RETRY)
    marks = ", ".join("?" * len(urls))
    known = {r[0] for r in conn.execute(
        f"SELECT url FROM summaries WHERE url IN ({marks}) AND (body IS NOT NULL OR fetched_at > ?)", (*urls, since)
    )}
    at_once = asyncio.Semaphore(MAX_PARALLEL)

    async def one(url: str) -> tuple[str, str | None, str | None, str] | None:
        title = text = None
        async with at_once:
            try:
                async with asyncio.timeout(SECONDS):
                    page = await fetch_page(client, url)
                if page:
                    title, text = await asyncio.to_thread(parse_summary, page)
            except httpx.ConnectError:
                return None  # perhaps this computer is offline: ask again next time
            except (httpx.HTTPError, httpx.InvalidURL, TimeoutError, ValueError) as exc:
                log.info("no description from %s: %r", url, exc)
        return url, title, text, iso_utc(datetime.now(UTC))

    found = await asyncio.gather(*(one(u) for u in dict.fromkeys(urls) if u not in known))
    with conn:
        conn.executemany("INSERT OR REPLACE INTO summaries VALUES (?, ?, ?, ?)", [f for f in found if f])


def summaries(conn: sqlite3.Connection, event_ids: list[int]) -> dict[int, dict]:
    """Event id -> {title, text}, from what is stored. GDELT's headline comes before the page's own."""
    marks = ", ".join("?" * len(event_ids))
    return {r["id"]: {"title": r["title"], "text": r["body"]} for r in conn.execute(
        f"""SELECT e.id, COALESCE(NULLIF(a.title, ''), s.title) AS title, s.body FROM events e
            LEFT JOIN articles a ON a.url = e.url LEFT JOIN summaries s ON s.url = e.url
            WHERE e.id IN ({marks})""", event_ids,
    )}


def urls_of(conn: sqlite3.Connection, event_ids: list[int]) -> list[str]:
    marks = ", ".join("?" * len(event_ids))
    return [r[0] for r in conn.execute(f"SELECT DISTINCT url FROM events WHERE id IN ({marks})", event_ids)]


def prune_summaries(conn: sqlite3.Connection) -> None:
    """A description goes when the last event of its story does."""
    with conn:
        conn.execute("DELETE FROM summaries WHERE url NOT IN (SELECT url FROM events)")
