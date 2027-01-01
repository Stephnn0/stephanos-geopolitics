"""Where resources are: reading each source, then the bundled file."""

import json

from app.countries import all_countries
from app.resources import KINDS, resources
from scripts.build_resources import Finder, gather, read_centers, read_fields, read_nuclear, read_plants, tidy

BOX = lambda iso3, x, y, w: {"properties": {"iso3": iso3}, "geometry": {"type": "Polygon", "coordinates": [[[x, y], [x + w, y], [x + w, y + w], [x, y + w], [x, y]]]}}  # noqa: E731
finder = Finder([BOX("ZAF", 0, 0, 20), BOX("LSO", 8, 8, 2), BOX("FRA", 40, 40, 5)])


def test_finder_knows_enclaves_and_what_stands_just_off_the_coast():
    assert finder.at(9, 9) == "LSO" and finder.at(5, 5) == "ZAF"
    assert finder.at(42, 39.2) == "FRA"  # a rig off the coast
    assert finder.at(-50, -50) is None


def test_read_plants_leaves_out_nuclear_and_corrects_codes():
    text = "country,name,capacity_mw,latitude,longitude,primary_fuel\nKOS,Big  dam,35.04,42.1,20.9,Hydro\nFRA,Old,900,42,42,Nuclear\n"
    assert read_plants(text) == [("XKX", "hydro", [42.1, 20.9, "Big dam", 35.0])]


def test_read_nuclear_adds_up_the_working_reactors_of_a_plant():
    text = ("Name,Latitude,Longitude,Status,Capacity\nDoel-1,42,42,Operational,400\nDoel-2,42,42,Operational,500\n"
            "Doel 2-1,42,42,Operational,100\nDoel-3,42,42,Shutdown,999\nMaanshan-2,42,42,Operational,900\nHinkley Point B-1,42,42,Shutdown,1\n")
    assert read_nuclear(text, finder) == [("FRA", "nuclear", [42.0, 42.0, "Doel", 1000.0])]


def test_tidy_lowers_only_names_written_in_capitals():
    assert [tidy(n) for n in ("RALCO", "ATACAMA (CC1-CC2)", "Hope  Creek", "CEFR II")] == ["Ralco", "Atacama (CC1-CC2)", "Hope Creek", "Cefr II"]


def test_read_centers_skips_towers_and_takes_the_middle_of_a_building():
    elements = [{"lat": 5, "lon": 5, "tags": {"man_made": "tower"}}, {"center": {"lat": 9, "lon": 9}, "tags": {"operator": "Cloud"}}]
    assert read_centers(json.dumps({"elements": elements}), finder) == [("LSO", "data", [9.0, 9.0, "Cloud", None])]


def test_read_fields_counts_a_field_once_and_places_those_of_lost_countries():
    text = "i,n,c,iso\nq1,Brent,Point(42 42),GBR\nq1,Brent,Point(42 42),NOR\nq2,,Point(42.5 42),SUN\n"
    assert read_fields(text, finder) == [("GBR", "fields", [42.0, 42.0, "Brent", None]), ("FRA", "fields", [42.0, 42.5, "", None])]


def test_gather_puts_the_largest_first():
    small, large = [1.0, 1.0, "a", 5.0], [2.0, 2.0, "b", 50.0]
    assert gather([("FRA", "wind", small), (None, "wind", large), ("FRA", "wind", large)]) == {"FRA": {"wind": [large, small]}}


def test_bundled_file_covers_the_world():
    found = {c: resources(c) for c in all_countries()}
    assert sum(1 for f in found.values() if f) > 170
    for places in found.values():
        assert list(places) == [k for k in KINDS if k in places]
        for points in places.values():
            assert all(-90 <= lat <= 90 and -180 <= lon <= 180 for lat, lon, *_ in points)
    count = lambda iso3, kind: len(found[iso3].get(kind, []))  # noqa: E731
    assert 50 <= count("USA", "nuclear") <= 60 and 17 <= count("FRA", "nuclear") <= 19
    assert count("DEU", "nuclear") == count("TWN", "nuclear") == count("ITA", "nuclear") == 0
    assert count("USA", "hydro") > 1000 and count("USA", "data") > 500 and count("ZAF", "minerals") > 200


def test_route(client):
    assert client.get("/api/country/CHE/resources").json()["nuclear"][0][3] > 500
    assert client.get("/api/country/ZZZ/resources").status_code == 404
