"""World Bank client: a few yearly key facts per country, cached for a week."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx

from app.db import cache_get, cache_put

log = logging.getLogger(__name__)

URL = "https://api.worldbank.org/v2/country/all/indicator/{id}"
INDICATORS = [  # id, label, unit
    ("SP.POP.TOTL", "Population", "people"),
    ("NY.GDP.MKTP.CD", "GDP (US$)", "US$"),
    ("FP.CPI.TOTL.ZG", "Inflation (%)", "%"),
    ("MS.MIL.XPND.GD.ZS", "Military spending (% of GDP)", "% of GDP"),
]
CACHE_FOR = timedelta(days=7)
TIMEOUT = 20.0


class FactsUnavailable(Exception):
    """No indicator could be loaded, now or from the cache."""


class FactsClient:
    def __init__(
        self,
        http: httpx.AsyncClient,
        db_path: Path,
        now: Callable[[], datetime] = lambda: datetime.now(UTC),
    ) -> None:
        self._http, self._db_path, self._now = http, db_path, now
        self._lock = asyncio.Lock()  # two panels opened at once must not both download

    async def get(self, iso3: str) -> list[dict]:
        """[{label, value, unit, year}]; empty for a country the World Bank does not list."""
        async with self._lock:
            tables = await asyncio.gather(*(self._table(id_) for id_, _, _ in INDICATORS))
        if all(t is None for t in tables):
            raise FactsUnavailable
        return [
            {"label": label, "value": table[iso3][0], "unit": unit, "year": table[iso3][1]}
            for (_, label, unit), table in zip(INDICATORS, tables, strict=True)
            if table and iso3 in table
        ]

    async def _table(self, indicator: str) -> dict[str, list] | None:
        """{iso3: [value, year]} for every country: cached, else fetched, else stale, else None."""
        key = f"worldbank:{indicator}"
        cached = await asyncio.to_thread(cache_get, self._db_path, key)
        if cached and self._now() - cached[1] < CACHE_FOR:
            return cached[0]
        try:
            resp = await self._http.get(
                URL.format(id=indicator),
                params={"format": "json", "mrnev": 1, "per_page": 400},
                timeout=TIMEOUT,
            )
            resp.raise_for_status()
            table = parse_indicator(resp.json())
        except (httpx.HTTPError, ValueError, TypeError, KeyError) as exc:
            log.warning("World Bank %s failed: %s", indicator, exc)
            return cached[0] if cached else None
        await asyncio.to_thread(cache_put, self._db_path, key, table, self._now())
        return table


def parse_indicator(body: list) -> dict[str, list]:
    """World Bank `[page info, rows]` -> {iso3: [value, year]}. ValueError on an error body."""
    if not (isinstance(body, list) and len(body) == 2 and isinstance(body[1], list)):
        raise ValueError("not an indicator response")
    return {
        r["countryiso3code"]: [r["value"], int(r["date"])]
        for r in body[1]
        if r["countryiso3code"] and r["value"] is not None
    }
