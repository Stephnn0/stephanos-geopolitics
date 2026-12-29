"""GDELT DOC 2.0 client: headlines for one country, throttled and cached."""

from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx

from app.countries import all_countries
from app.db import cache_get, cache_put, iso_utc

log = logging.getLogger(__name__)

DOC_URL = "https://api.gdeltproject.org/api/v2/doc/doc"
TOPICS = "(government OR military OR sanctions OR diplomacy OR conflict) sourcelang:english"
MIN_INTERVAL = 6.0  # seconds between calls
CACHE_FOR = timedelta(minutes=30)
FIRST_BACKOFF, MAX_BACKOFF = 60.0, 900.0  # seconds after a 429, which has no Retry-After
TIMEOUT = 20.0


class HeadlineClient:
    """One call at a time, at least MIN_INTERVAL apart. Never raises on a bad response."""

    def __init__(
        self,
        http: httpx.AsyncClient,
        db_path: Path,
        clock: Callable[[], float] = time.monotonic,
        now: Callable[[], datetime] = lambda: datetime.now(UTC),
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    ) -> None:
        self._http, self._db_path = http, db_path
        self._clock, self._now, self._sleep = clock, now, sleep
        self._lock = asyncio.Lock()
        self._next_call = float("-inf")
        self._backoff_until = float("-inf")
        self._backoff = FIRST_BACKOFF

    async def get(
        self, iso3: str, abandoned: Callable[[], Awaitable[bool]] | None = None
    ) -> dict:
        """{status, fetched_at, articles}: fresh, else the cached copy, else "unavailable".

        `abandoned` is asked just before calling out, so clicking through ten countries
        does not leave the last one waiting a minute behind the other nine.
        """
        key = f"headlines:{iso3}"
        cached = await asyncio.to_thread(cache_get, self._db_path, key)
        if not self._fresh(cached):
            async with self._lock:
                cached = await asyncio.to_thread(cache_get, self._db_path, key)
                if not self._fresh(cached) and self._clock() >= self._backoff_until:
                    await self._sleep(max(0.0, self._next_call - self._clock()))
                    if not (abandoned and await abandoned()):
                        articles = await self._fetch(all_countries()[iso3])
                        if articles is not None:
                            cached = (articles, self._now())
                            await asyncio.to_thread(cache_put, self._db_path, key, *cached)
        if cached is None:
            return {"status": "unavailable", "fetched_at": None, "articles": []}
        return {"status": "ok", "fetched_at": iso_utc(cached[1]), "articles": cached[0]}

    def _fresh(self, cached: tuple[list, datetime] | None) -> bool:
        return cached is not None and self._now() - cached[1] < CACHE_FOR

    async def _fetch(self, name: str) -> list[dict] | None:
        """Articles, or None if the API refused, failed, or sent an error as HTTP 200 text."""
        params = {
            "query": f'"{name}" {TOPICS}',
            "mode": "artlist",
            "format": "json",
            "maxrecords": 25,
            "timespan": "3d",
            "sort": "hybridrel",
        }
        try:
            resp = await self._http.get(DOC_URL, params=params, timeout=TIMEOUT)
            if resp.status_code == 429:
                self._backoff_until = self._clock() + self._backoff
                self._backoff = min(self._backoff * 2, MAX_BACKOFF)
                log.warning("DOC API rate limit; pausing headline calls")
                return None
            resp.raise_for_status()
            articles = parse_articles(resp.json())
        except (httpx.HTTPError, ValueError, TypeError, AttributeError) as exc:
            log.warning("DOC API gave no usable headlines: %s", exc)
            return None
        finally:
            self._next_call = self._clock() + MIN_INTERVAL
        self._backoff = FIRST_BACKOFF
        return articles


def parse_articles(body: dict) -> list[dict]:
    """DOC API JSON -> [{title, url, domain, seen_at}], one per title. No results is `{}`."""
    found: dict[str, dict] = {}
    for a in body.get("articles", []):
        try:
            title = a["title"].strip()
            seen = datetime.strptime(a["seendate"], "%Y%m%dT%H%M%SZ").replace(tzinfo=UTC)
            item = {
                "title": title, "url": a["url"], "domain": a["domain"], "seen_at": iso_utc(seen)
            }
        except (KeyError, TypeError, ValueError, AttributeError):
            continue
        if title:
            found.setdefault(title.casefold(), item)
    return list(found.values())
