"""The history maps: the builder's own functions, then the 20 files it wrote."""

import json
from pathlib import Path

import pytest

from scripts import build_history as b
from scripts.atlas_data import MAPS

HISTORY = Path(__file__).resolve().parents[2] / "frontend" / "public" / "history"


def test_project_matches_known_equal_earth_points():
    assert b.project(0, 0) == (b.WIDTH / 2, pytest.approx(b.HEIGHT / 2))
    assert b.project(180, 0)[0] == pytest.approx(b.WIDTH)
    x, y = b.project(-180, 90)
    assert y == pytest.approx(0)
    assert x / b.WIDTH == pytest.approx(0.205, abs=0.003)  # the pole is a line, 0.59 of the width


def test_area_of_a_one_degree_square_at_the_equator():
    square = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]
    assert b.area([[square]]) == pytest.approx(12_364, rel=0.01)
    assert b.area([[square, square]]) == pytest.approx(0)  # a hole is subtracted


def test_path_drops_rings_smaller_than_the_grid():
    tiny = [[0, 0], [0.001, 0], [0.001, 0.001], [0, 0]]
    big = [[0, 0], [10, 0], [10, 10], [0, 0]]
    assert b.path([[tiny]]) == ""
    assert b.path([[tiny], [big]]).count("M") == 1


def test_neighbours_still_share_their_border_after_rounding():
    border = [[10, 0], [10.03, 4.01], [9.98, 7], [10, 10]]
    left = [[0, 0], *border, [0, 10], [0, 0]]
    right = [[20, 0], *border, [20, 10], [20, 0]]
    shared = set(b.grid(border))
    assert shared <= set(b.grid(left)) and shared <= set(b.grid(right))


def test_antarctica_is_left_out():
    ice = [[-60, -80], [60, -80], [60, -70], [-60, -80]]
    land = [[0, 0], [10, 0], [10, 10], [0, 0]]
    assert b.without_antarctica([[ice], [land]]) == [[land]]


def basemap(name, subject=None, side=10):
    ring = [[0, 0], [side, 0], [side, side], [0, 0]]
    geometry = {"type": "MultiPolygon", "coordinates": [[ring]]}
    return {"properties": {"NAME": name, "SUBJECTO": subject}, "geometry": geometry}


def test_basemap_labels_are_fixed_and_empires_joined():
    raw = {"features": [basemap("Manchu Empire", "Manchu Empire"), basemap("Rupert's Land", "United Kingdom"),
                        basemap("Neterlands", "Neterlands"), basemap(None), basemap("  ")]}
    got = [(t.name, t.ruler) for t in b.from_basemap(raw, "1715")]
    assert got == [("Qing China", "Qing China"), ("Rupert's Land", "Great Britain"),
                   ("Netherlands", "Netherlands"), (None, None), (None, None)]


def test_a_label_known_to_be_wrong_is_removed():
    assert [(t.name, t.ruler) for t in b.from_basemap({"features": [basemap("Hittites")]}, "-1000")] == [(None, None)]


def test_colors_are_unique_within_a_map_and_stable_across_maps():
    colors = b.assign_colors([["a", "b"], ["b", "c"], ["c", "a"]])
    assert len({colors["a"], colors["b"], colors["c"]}) == 3


# --- the files the app ships ---

@pytest.fixture(scope="module")
def atlas():
    index = json.loads((HISTORY / "index.json").read_text())
    return index["maps"], {m["id"]: json.loads((HISTORY / f"{m['id']}.json").read_text()) for m in index["maps"]}


def test_twenty_maps_in_order(atlas):
    maps, _ = atlas
    years = [m["year"] for m in maps]
    assert len(maps) == 20 and years == sorted(years) and (years[0], years[-1]) == (-3000, 2019)
    assert (maps[0]["label"], maps[6]["label"], maps[-1]["label"]) == ("3000 BC", "100 AD", "2019")


@pytest.mark.parametrize("wanted", MAPS, ids=lambda m: m["id"])
def test_every_leading_power_is_drawn(atlas, wanted):
    maps, files = atlas
    entry = next(m for m in maps if m["id"] == wanted["id"])
    names = [p["name"] for p in entry["powers"]]
    assert sorted(names) == sorted(wanted["powers"]) and 5 <= len(names) <= 8
    assert len({p["color"] for p in entry["powers"]}) == len(names)
    assert {s["power"] for s in files[wanted["id"]]["shapes"]} >= set(range(len(names)))
    assert all(p["area"] > 0 for p in entry["powers"])


def test_a_lineage_keeps_its_color(atlas):
    colors = {}
    for m in atlas[0]:
        for p in m["powers"]:
            assert colors.setdefault(p["line"], p["color"]) == p["color"]
    assert len({m["id"] for m in atlas[0] for p in m["powers"] if p["line"] == "China"}) > 12


def ruler(files, year, name):
    return next(s["ruler"] for s in files[year]["shapes"] if s["name"] == name)


def test_colonies_have_the_right_rulers(atlas):
    _, files = atlas
    assert ruler(files, "1914", "Kenya") == "United Kingdom"
    assert ruler(files, "1914", "German East Africa") == "Germany"
    assert ruler(files, "1938", "Ethiopia") == "Italy"
    assert ruler(files, "1960", "Angola") == "Portugal"
    assert ruler(files, "2019", "Kenya") == "Kenya"


def test_known_sizes(atlas):
    """Within 10% of published figures, so projection and joining are sane."""
    area = {(m["id"], p["name"]): p["area"] for m in atlas[0] for p in m["powers"]}
    assert area["2019", "Russia"] == pytest.approx(17.0, rel=0.1)
    assert area["2019", "Brazil"] == pytest.approx(8.5, rel=0.1)
    assert area["1960", "Soviet Union"] == pytest.approx(22.3, rel=0.1)


def test_files_stay_small():
    assert all(f.stat().st_size < 700_000 for f in HISTORY.glob("*.json"))


def test_label_point_lies_inside_a_bent_shape():
    bent = [[0, 0], [30, 0], [30, 4], [4, 4], [4, 30], [0, 30], [0, 0]]  # its center is outside it
    x, y = b.label_point([[bent]])
    left, top = b.project(0, 30)
    corner_x, corner_y = b.project(4, 4)
    assert left < x and top < y and (x < corner_x + 5 or y > corner_y - 5)


def test_every_power_has_a_label_point_on_the_map(atlas):
    assert all(0 <= p["at"][0] <= 100 and 0 <= p["at"][1] <= 100 for m in atlas[0] for p in m["powers"])


@pytest.mark.parametrize("map_id", ["1914", "1938", "1960", "2019"])
def test_land_the_modern_source_leaves_out_is_still_drawn(atlas, map_id):
    """Otherwise Greenland and the middle of Arabia look like sea."""
    first = atlas[1][map_id]["shapes"][0]  # first, so every named territory covers it
    assert (first["name"], first["ruler"], first["power"]) == (None, None, None)
    assert len(first["d"]) > 10_000
