"""Outside datasets: download, parse, keep a saved copy, and fall back to it."""

from __future__ import annotations

import asyncio
import logging
from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx

from app.db import cache_get, cache_put

log = logging.getLogger(__name__)

RETRY_AFTER = timedelta(minutes=5)  # a source that just failed is left alone this long


@dataclass(frozen=True)
class Dataset:
    key: str  # change it when `parse` returns a new shape, so old copies are not reused
    urls: tuple[str, ...]
    parse: Callable[[list[bytes]], Any]  # result must be JSON; raise ValueError on a bad body
    max_age: timedelta
    # For a source that names its newest file: bodies of `urls` -> the addresses `parse` needs.
    follow: Callable[[list[bytes]], tuple[str, ...]] | None = None


@dataclass(frozen=True)
class Loaded:
    value: Any
    fetched_at: datetime
    stale: bool  # older than max_age because the source could not be reached


class DatasetClient:
    def __init__(
        self,
        http: httpx.AsyncClient,
        db_path: Path,
        now: Callable[[], datetime] = lambda: datetime.now(UTC),
    ) -> None:
        self._http, self._db_path, self._now = http, db_path, now
        self._locks: defaultdict[str, asyncio.Lock] = defaultdict(asyncio.Lock)
        self._failed: dict[str, datetime] = {}

    async def get(self, ds: Dataset) -> Loaded | None:
        """The saved copy while fresh, else a new download, else the old copy, else None."""
        key = f"dataset:{ds.key}"
        async with self._locks[ds.key]:
            saved = await asyncio.to_thread(cache_get, self._db_path, key)
            now = self._now()
            if saved and now - saved[1] < ds.max_age:
                return Loaded(*saved, stale=False)
            fallback = Loaded(*saved, stale=True) if saved else None
            if ds.key in self._failed and now - self._failed[ds.key] < RETRY_AFTER:
                return fallback
            try:
                bodies = await self._download(ds.urls)
                if ds.follow:
                    bodies = await self._download(ds.follow(bodies))
                value = await asyncio.to_thread(ds.parse, bodies)
            except Exception as exc:  # a parser can fail in any way on an unexpected body
                log.warning("dataset %s failed: %r", ds.key, exc)
                self._failed[ds.key] = now
                return fallback
            self._failed.pop(ds.key, None)
            await asyncio.to_thread(cache_put, self._db_path, key, value, now)
            return Loaded(value, now, stale=False)

    async def _download(self, urls: tuple[str, ...]) -> list[bytes]:
        replies = await asyncio.gather(*(self._http.get(url) for url in urls))
        return [r.raise_for_status().content for r in replies]
