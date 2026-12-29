"""Country code lookups. Everything after parsing uses ISO 3166 alpha-3."""

import csv
from functools import cache
from pathlib import Path

CSV_PATH = Path(__file__).parent / "data" / "countries.csv"

CONTINENTS = {
    "AF": "Africa",
    "AN": "Antarctica",
    "AS": "Asia",
    "EU": "Europe",
    "NA": "North America",
    "OC": "Oceania",
    "SA": "South America",
}


@cache
def _rows() -> tuple[dict[str, str], ...]:
    with CSV_PATH.open(encoding="utf-8", newline="") as fh:
        return tuple(csv.DictReader(fh))


@cache
def _fips_map() -> dict[str, str]:
    return {r["fips"]: r["iso3"] for r in _rows() if r["fips"]}


def fips_to_iso3(code: str) -> str | None:
    """GDELT ActionGeo FIPS 10-4 code (e.g. "CH" = China) -> ISO alpha-3, or None."""
    return _fips_map().get(code.strip().upper()) if code else None


@cache
def _iso3_set() -> frozenset[str]:
    return frozenset(r["iso3"] for r in _rows())


def actor_to_iso3(code: str) -> str | None:
    """GDELT actor country code (CAMEO, mostly ISO alpha-3) -> ISO alpha-3, or None.

    Region codes such as "EUR" or "AFR" are not countries and give None.
    """
    code = code.strip().upper() if code else ""
    return code if code in _iso3_set() else None


def all_countries() -> dict[str, str]:
    """ISO alpha-3 -> display name for every known country."""
    return {r["iso3"]: r["name"] for r in _rows()}


@cache
def _info() -> dict[str, dict[str, str]]:
    return {
        r["iso3"]: {
            "iso3": r["iso3"],
            "iso2": r["iso2"],
            "name": r["name"],
            "continent": CONTINENTS[r["continent"]],
        }
        for r in _rows()
    }


def country_info(iso3: str) -> dict[str, str]:
    """{iso3, iso2, name, continent} for a known country. iso2 is what flags are keyed by."""
    return _info()[iso3]
