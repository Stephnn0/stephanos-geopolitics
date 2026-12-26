"""Test helper: build valid 61-column GDELT 2.0 export rows."""

import io
import zipfile

FIELDS = {
    "id": 0, "sqldate": 1, "actor1": 6, "actor1_country": 7, "actor1_type": 12,
    "actor2": 16, "actor2_country": 17, "actor2_type": 22, "root": 25,
    "event_code": 26, "root_code": 28, "quad": 29, "goldstein": 30, "mentions": 31,
    "tone": 34, "geo_type": 51, "place": 52, "geo_fips": 53, "lat": 56, "lon": 57,
    "date_added": 59, "url": 60,
}


def make_row(**overrides) -> list[str]:
    """A valid cross-border event: USA vs CHN, located in Beijing."""
    row = [""] * 61
    values = {
        "id": "1001", "sqldate": "20261224", "actor1": "UNITED STATES",
        "actor1_country": "USA", "actor1_type": "", "actor2": "CHINA",
        "actor2_country": "CHN", "actor2_type": "", "root": "1", "event_code": "190",
        "root_code": "19", "quad": "4", "goldstein": "-10.0", "mentions": "10",
        "tone": "-5.5", "geo_type": "4", "place": "Beijing, Beijing, China",
        "geo_fips": "CH", "lat": "39.9289", "lon": "116.388",
        "date_added": "20261225121500", "url": "https://example.com/story",
    }
    values.update({k: str(v) for k, v in overrides.items()})
    for name, value in values.items():
        row[FIELDS[name]] = value
    return row


def make_zip(rows: list[list[str]], raw_lines: list[str] = ()) -> bytes:
    lines = ["\t".join(r) for r in rows] + list(raw_lines)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("20261225121500.export.CSV", "\n".join(lines) + "\n")
    return buf.getvalue()


def make_event(**changes):
    """A parsed Event with fields replaced, e.g. make_event(id=5, added_at=dt)."""
    import dataclasses

    from app.gdelt import parse_row

    return dataclasses.replace(parse_row(make_row()), **changes)
