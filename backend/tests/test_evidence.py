"""How many separate outlets carry the same story."""

from datetime import UTC, datetime

import pytest

from app.db import connect, save_file
from app.evidence import outlets
from tests.gdelt_rows import make_event

AT = datetime(2026, 12, 25, 12, tzinfo=UTC)


@pytest.fixture
def count(tmp_path):
    """Saves events given as dicts of changes, returns the outlet count of the first."""
    conn = connect(tmp_path / "geo.db")

    def run(*changes):
        events = [make_event(id=i, added_at=AT, **c) for i, c in enumerate(changes, 1)]
        save_file(conn, "20261225120000", events)
        return outlets(conn, [1])[1]

    yield run
    conn.close()


A, B, C = ({"url": f"https://{d}/x"} for d in ("a.com", "b.com", "c.com"))


def test_counts_distinct_domains(count):
    assert count(A, B, C, {"url": "https://a.com/other"}) == 3


def test_www_is_the_same_outlet(count):
    assert count({"url": "https://www.bbc.com/1"}, {"url": "https://bbc.com/2"}) == 1


def test_swapped_actors_are_the_same_story(count):
    assert count(A, {**B, "actor1_iso3": "CHN", "actor2_iso3": "USA"}) == 2


@pytest.mark.parametrize("change", [
    {"iso3": "FRA"}, {"event_code": "043"}, {"actor2_iso3": "RUS"},
    {"event_date": datetime(2026, 12, 23).date()},
])
def test_a_different_place_kind_pair_or_day_is_another_story(count, change):
    assert count(A, {**B, **change}) == 1


def test_a_related_code_in_the_same_family_matches(count):
    assert count({**A, "event_code": "190"}, {**B, "event_code": "193"}) == 2


def test_without_both_countries_the_names_and_place_must_match(count):
    """Else every domestic event in a big country on one day would look widely confirmed."""
    local = {"actor1_iso3": None, "actor2_iso3": None, "actor1": "POLICE", "actor2": "", "place": "Lyon"}
    assert count({**A, **local}, {**B, **local}, {**C, **local, "place": "Paris"}) == 2


def test_no_ids(tmp_path):
    assert outlets(connect(tmp_path / "geo.db"), []) == {}
