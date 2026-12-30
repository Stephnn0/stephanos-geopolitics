"""The US Treasury's sanctions list (OFAC SDN), counted by the addresses of those on it."""

import csv
import io
import logging
from collections import Counter, defaultdict
from datetime import timedelta

from app.countries import all_countries
from app.datasets import Dataset

log = logging.getLogger(__name__)

EMPTY = "-0-"
# OFAC's spellings where they differ from ours. Regions go to the country they are widely
# recognised as part of; ones claimed by two countries, such as Kashmir, are left out.
SPELLINGS = {
    "bahamas, the": "BHS",
    "burma": "MMR",
    "congo, democratic republic of the": "COD",
    "congo, republic of the": "COG",
    "cote d ivoire": "CIV",
    "czech republic": "CZE",
    "korea, north": "PRK",
    "korea, south": "KOR",
    "macau": "MAC",
    "man, isle of": "IMN",
    "netherlands": "NLD",
    "north macedonia, the republic of": "MKD",
    "palestinian": "PSE",
    "the gambia": "GMB",
    "virgin islands, british": "VGB",
    "west bank": "PSE",
    "region: crimea": "UKR",
    "region: gaza": "PSE",
    "region: iran": "IRN",
    "region: north gaza": "PSE",
    "region: northern gaza": "PSE",
    "region: northern mali": "MLI",
    "region: russia": "RUS",
    "region: west bank": "PSE",
}


def parse_ofac(bodies: list[bytes]) -> dict[str, dict]:
    """[sdn.csv, add.csv] -> ISO alpha-3 -> {names, programs: [[programme, names]], most first}."""
    # Neither file has a heading row. Short rows are the end-of-file marker.
    sdn, add = (list(csv.reader(io.StringIO(b.decode("utf-8", "replace")))) for b in bodies)
    programs = {r[0]: r[3].strip().split("] [") for r in sdn if len(r) > 3 and r[0].isdigit()}
    if not programs:
        raise ValueError("the sanctions list is empty or not a list")
    codes = {name.lower(): iso3 for iso3, name in all_countries().items()} | SPELLINGS
    listed: defaultdict[str, set[str]] = defaultdict(set)
    unknown = Counter()
    for r in add:
        if len(r) < 5 or r[0] not in programs or (country := r[4].strip()) == EMPTY:
            continue
        if iso3 := codes.get(country.lower()):
            listed[iso3].add(r[0])
        else:
            unknown[country] += 1
    if unknown:
        log.info("sanctions list countries not matched: %s", dict(unknown))
    result = {}
    for iso3, ids in listed.items():
        count = Counter(p for i in ids for p in programs[i] if p != EMPTY)
        ranked = sorted(count.items(), key=lambda item: (-item[1], item[0]))
        result[iso3] = {"names": len(ids), "programs": [list(p) for p in ranked]}
    if not result:  # a web page can parse as CSV; it must not replace the saved list
        raise ValueError("the sanctions address list names no known country")
    return result


BASE = "https://www.treasury.gov/ofac/downloads/"
SANCTIONS = Dataset("ofac", (f"{BASE}sdn.csv", f"{BASE}add.csv"), parse_ofac, timedelta(days=1))
