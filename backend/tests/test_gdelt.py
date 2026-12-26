import io
import zipfile
from datetime import UTC, date, datetime

import pytest

from app.gdelt import category_for, is_geopolitical, parse_row, parse_zip
from tests.gdelt_rows import make_row, make_zip


@pytest.mark.parametrize("root,category", [
    ("04", "cooperation"), ("13", "tension"), ("14", "protest"),
    ("15", "military"), ("17", "sanctions"), ("19", "violence"),
])
def test_category_for(root, category):
    assert category_for(root) == category


def test_category_bounds():
    assert category_for("01") == "cooperation"
    assert category_for("08") == "cooperation"
    assert category_for("09") == "tension"
    assert category_for("16") == "sanctions"
    assert category_for("20") == "violence"


def test_geopolitical_two_countries():
    assert is_geopolitical(make_row())


def test_geopolitical_single_gov_actor():
    row = make_row(actor1_country="USA", actor1_type="GOV", actor2="", actor2_country="")
    assert is_geopolitical(row)


def test_not_geopolitical_police_and_civilians():
    row = make_row(actor1_country="USA", actor1_type="COP",
                   actor2_country="USA", actor2_type="CVL")
    assert not is_geopolitical(row)


def test_same_country_no_types_is_not_geopolitical():
    assert not is_geopolitical(make_row(actor2_country="USA"))


def test_parse_row_fields():
    e = parse_row(make_row())
    assert e is not None
    assert e.id == 1001
    assert e.added_at == datetime(2026, 12, 25, 12, 15, tzinfo=UTC)
    assert e.event_date == date(2026, 12, 24)
    assert e.iso3 == "CHN"
    assert (e.actor1, e.actor2) == ("UNITED STATES", "CHINA")
    assert (e.actor1_iso3, e.actor2_iso3) == ("USA", "CHN")
    assert (e.event_code, e.category, e.quad_class) == ("190", "violence", 4)
    assert (e.goldstein, e.mentions, e.tone) == (-10.0, 10, -5.5)
    assert (e.lat, e.lon) == (39.9289, 116.388)
    assert e.precise is True
    assert e.url == "https://example.com/story"


@pytest.mark.parametrize("row", [
    make_row(root="0"),
    make_row(geo_fips="ZZ"),
    make_row(geo_fips=""),
    make_row()[:60],
    make_row(sqldate="20261217"),  # 8 days before DATEADDED
    make_row(actor2_country="USA"),  # not geopolitical
])
def test_parse_row_rejects(row):
    assert parse_row(row) is None


def test_parse_row_keeps_seven_days_old():
    assert parse_row(make_row(sqldate="20261218")) is not None


def test_country_level_is_not_precise():
    assert parse_row(make_row(geo_type="1")).precise is False
    assert parse_row(make_row(geo_type="3")).precise is True


def test_blank_coordinates():
    e = parse_row(make_row(lat="", lon=""))
    assert e.lat is None and e.lon is None


def test_garbage_number_is_rejected_not_raised():
    assert parse_row(make_row(mentions="lots")) is None


def test_parse_zip_survives_malformed_rows():
    data = make_zip(
        [make_row(id=1), make_row(id=2, quad="x"), make_row(id=3)],
        raw_lines=["only\tthree\tcolumns", "\xff\xfe broken bytes", 'a "quote\tinside'],
    )
    assert [e.id for e in parse_zip(data)] == [1, 3]


def test_parse_zip_quotes_are_literal():
    row = make_row(actor1='"THE" PEOPLE', place='Somewhere "quoted", China')
    (e,) = parse_zip(make_zip([row]))
    assert e.actor1 == '"THE" PEOPLE'
    assert e.place == 'Somewhere "quoted", China'


def test_parse_zip_invalid_utf8():
    row = "\t".join(make_row(actor1="CAF\udcff")).encode("utf-8", "surrogateescape")

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("x.export.CSV", row + b"\n")
    (e,) = parse_zip(buf.getvalue())
    assert e.actor1 == "CAF�"
