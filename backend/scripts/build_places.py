"""Cities and peaks of each country, and the rivers, lakes, mountains and deserts of the world.

Writes app/data/places.json and frontend/public/terrain.json from Natural Earth, public domain.
Run with `make places` (needs network). `python -m scripts.build_places FOLDER` keeps the downloads there.
"""

from __future__ import annotations

import json
import sys
import tempfile
from collections import defaultdict
from pathlib import Path

import httpx

from app.countries import all_countries
from app.stored import DATA
from scripts.build_resources import AGENT, SHAPES, Finder

BASE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
FILES = {
    "cities": "ne_10m_populated_places_simple", "peaks": "ne_10m_geography_regions_elevation_points",
    "rivers": "ne_50m_rivers_lake_centerlines", "lakes": "ne_50m_lakes", "areas": "ne_10m_geography_regions_polys",
}
TERRAIN = SHAPES.parent / "terrain.json"
MOST_CITIES, MOST_PEAKS = 30, 8
AREAS = {"Range/mtn": "mountains", "Desert": "desert"}


def cities(features: list[dict], finder: Finder) -> dict[str, list]:
    """The capital first, then the largest."""
    found = defaultdict(list)
    for f in features:
        p = f["properties"]
        iso3 = p["adm0_a3"] if p["adm0_a3"] in all_countries() else finder.at(p["latitude"], p["longitude"])
        if iso3 and p["pop_max"] > 0 and not p["featurecla"].endswith("station"):
            found[iso3].append([round(p["latitude"], 3), round(p["longitude"], 3), p["name"], p["pop_max"], p["featurecla"] == "Admin-0 capital"])
    return {c: sorted(rows, key=lambda r: (not r[4], -r[3]))[:MOST_CITIES] for c, rows in found.items()}


def peaks(features: list[dict], finder: Finder) -> dict[str, list]:
    found = defaultdict(list)
    for f in features:
        p, (lon, lat) = f["properties"], f["geometry"]["coordinates"][:2]
        iso3 = finder.at(lat, lon)
        if iso3 and p["featurecla"] == "mountain" and p["name"]:
            found[iso3].append([round(lat, 3), round(lon, 3), p["name"], p["elevation"]])
    return {c: sorted(rows, key=lambda r: -r[3])[:MOST_PEAKS] for c, rows in found.items()}


def lighter(coordinates: list, digits: int = 2) -> list:
    """Coordinates to about a kilometre, without the points that then fall together."""
    if isinstance(coordinates[0], (int, float)):
        return [round(coordinates[0], digits), round(coordinates[1], digits)]
    inner = [lighter(c, digits) for c in coordinates]
    if isinstance(inner[0][0], (int, float)):
        return [p for i, p in enumerate(inner) if i == 0 or p != inner[i - 1]]
    return inner


def shapes(features: list[dict]) -> list[dict]:
    return [{"type": f["geometry"]["type"], "coordinates": lighter(f["geometry"]["coordinates"])} for f in features if f["geometry"] and f["geometry"]["coordinates"]]


def main(folder: Path) -> None:
    raw = {}
    with httpx.Client(headers=AGENT, timeout=120, follow_redirects=True) as client:
        for key, name in FILES.items():
            path = folder / f"{name}.json"
            if not path.exists():
                path.write_bytes(client.get(f"{BASE}{name}.geojson").raise_for_status().content)
            raw[key] = json.loads(path.read_text(encoding="utf-8"))["features"]
    finder = Finder(json.loads(SHAPES.read_text())["features"])
    towns, tops = cities(raw["cities"], finder), peaks(raw["peaks"], finder)
    places = {c: {"cities": towns.get(c, []), "peaks": tops.get(c, [])} for c in sorted(towns.keys() | tops.keys()) if c in all_countries()}
    (DATA / "places.json").write_text(json.dumps(places, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    kinds = defaultdict(list)
    for f in raw["areas"]:
        if kind := AREAS.get(f["properties"]["FEATURECLA"]):
            kinds[kind].append(f)
    terrain = {k: shapes(v) for k, v in {"mountains": kinds["mountains"], "desert": kinds["desert"], "lakes": raw["lakes"], "rivers": raw["rivers"]}.items()}
    TERRAIN.write_text(json.dumps(terrain, separators=(",", ":")), encoding="utf-8")
    print(len(places), "countries;", {k: len(v) for k, v in terrain.items()}, TERRAIN.stat().st_size)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        main(Path(sys.argv[1]))
    else:
        with tempfile.TemporaryDirectory() as temporary:
            main(Path(temporary))
