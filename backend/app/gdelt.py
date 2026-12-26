"""Download-free GDELT 2.0 event parsing and filtering (no DB, no network).

Column indices are zero-based, per the GDELT Event Codebook V2.0 (61 columns).
"""

from __future__ import annotations

import csv
import io
import sys
import zipfile
from dataclasses import dataclass
from datetime import UTC, date, datetime

from app.countries import actor_to_iso3, fips_to_iso3

N_COLUMNS = 61
csv.field_size_limit(sys.maxsize)  # a single oversized field must not abort the whole file

# Column indices
ID, SQLDATE = 0, 1
A1_NAME, A1_COUNTRY, A1_TYPE = 6, 7, 12
A2_NAME, A2_COUNTRY, A2_TYPE = 16, 17, 22
IS_ROOT, EVENT_CODE, ROOT_CODE = 25, 26, 28
QUAD, GOLDSTEIN, MENTIONS, TONE = 29, 30, 31, 34
GEO_TYPE, GEO_NAME, GEO_FIPS, GEO_LAT, GEO_LON = 51, 52, 53, 56, 57
DATE_ADDED, SOURCE_URL = 59, 60

MAX_EVENT_AGE_DAYS = 7  # older event dates are usually anniversaries or retrospectives

# Actor types that make an event geopolitical even within one country.
POLITICAL_TYPES = frozenset({"GOV", "MIL", "REB", "OPP", "SEP", "INS", "UAF", "IGO"})

# CAMEO root code (01-20) -> category key. UI labels live in the frontend.
CATEGORY_LABELS = {
    "cooperation": "Diplomacy",
    "tension": "Political tension",
    "protest": "Protest",
    "military": "Military posture",
    "sanctions": "Sanctions & pressure",
    "violence": "Violence",
}


@dataclass(frozen=True)
class Event:
    id: int
    added_at: datetime  # UTC
    event_date: date
    iso3: str  # where it happened (ActionGeo), ISO alpha-3
    actor1: str
    actor2: str
    actor1_iso3: str | None
    actor2_iso3: str | None
    event_code: str
    category: str
    quad_class: int
    goldstein: float
    mentions: int
    tone: float
    place: str
    lat: float | None
    lon: float | None
    precise: bool
    url: str


def category_for(root_code: str) -> str:
    """CAMEO root code "01".."20" -> one of the six category keys. Raises ValueError otherwise."""
    root = int(root_code)
    if 1 <= root <= 8:
        return "cooperation"
    if 9 <= root <= 13:
        return "tension"
    if root == 14:
        return "protest"
    if root == 15:
        return "military"
    if root in (16, 17):
        return "sanctions"
    if 18 <= root <= 20:
        return "violence"
    raise ValueError(f"unknown CAMEO root code: {root_code!r}")


def is_geopolitical(row: list[str]) -> bool:
    """Two different actor countries, or either actor is a state/armed/political type."""
    c1, c2 = row[A1_COUNTRY], row[A2_COUNTRY]
    if c1 and c2 and c1 != c2:
        return True
    return row[A1_TYPE] in POLITICAL_TYPES or row[A2_TYPE] in POLITICAL_TYPES


def _float_or_none(value: str) -> float | None:
    return float(value) if value.strip() else None


def parse_row(row: list[str]) -> Event | None:
    """One export row -> Event, or None if it fails a filtering rule or is malformed."""
    if len(row) != N_COLUMNS or row[IS_ROOT] != "1" or not is_geopolitical(row):
        return None
    iso3 = fips_to_iso3(row[GEO_FIPS])
    if iso3 is None:
        return None
    try:
        added_at = datetime.strptime(row[DATE_ADDED], "%Y%m%d%H%M%S").replace(tzinfo=UTC)
        event_date = datetime.strptime(row[SQLDATE], "%Y%m%d").date()
        if (added_at.date() - event_date).days > MAX_EVENT_AGE_DAYS:
            return None
        return Event(
            id=int(row[ID]),
            added_at=added_at,
            event_date=event_date,
            iso3=iso3,
            actor1=row[A1_NAME],
            actor2=row[A2_NAME],
            actor1_iso3=actor_to_iso3(row[A1_COUNTRY]),
            actor2_iso3=actor_to_iso3(row[A2_COUNTRY]),
            event_code=row[EVENT_CODE],
            category=category_for(row[ROOT_CODE]),
            quad_class=int(row[QUAD]),
            goldstein=float(row[GOLDSTEIN]),
            mentions=int(row[MENTIONS]),
            tone=float(row[TONE]),
            place=row[GEO_NAME],
            lat=_float_or_none(row[GEO_LAT]),
            lon=_float_or_none(row[GEO_LON]),
            precise=row[GEO_TYPE] != "1",
            url=row[SOURCE_URL],
        )
    except ValueError:
        return None


def parse_zip(data: bytes) -> list[Event]:
    """A GDELT .export.CSV.zip (tab-delimited despite the name) -> kept Events.

    Raises zipfile.BadZipFile for a corrupt archive; bad rows are skipped individually.
    """
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        raw = zf.read(zf.namelist()[0])
    text = raw.decode("utf-8", errors="replace")
    reader = csv.reader(io.StringIO(text, newline=""), delimiter="\t", quoting=csv.QUOTE_NONE)
    events = []
    for row in reader:
        event = parse_row(row)
        if event is not None:
            events.append(event)
    return events
