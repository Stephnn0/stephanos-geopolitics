"""Where each country's resources are: power plants, data centers, mineral deposits, oil and gas fields.

Writes app/data/resources.json. Run with `make resources` (needs network).
`python -m scripts.build_resources FOLDER` keeps the downloads in FOLDER, and uses those already there.
"""

from __future__ import annotations

import csv
import io
import json
import math
import re
import struct
import sys
import tempfile
import zipfile
from collections import defaultdict
from pathlib import Path

import httpx

from app.countries import all_countries
from app.resources import KINDS, PATH

SHAPES = Path(__file__).parents[2] / "frontend" / "public" / "countries.geojson"
AGENT = {"User-Agent": "geo-tracker-build/1.0"}
WIKIDATA = "https://query.wikidata.org/sparql"
# The optimizer is off because it chooses an order that times out.
FIELDS = """SELECT ?i ?n ?c ?iso WHERE {{ hint:Query hint:optimizer 'None'. ?i wdt:P31 wd:{0}. ?i wdt:P625 ?c.
OPTIONAL{{?i wdt:P17 ?k. ?k wdt:P298 ?iso.}} OPTIONAL{{?i rdfs:label ?n. FILTER(lang(?n)='en')}} }}"""
OSM = '[out:json][timeout:90];(nwr["telecom"="data_center"];nwr["building"="data_center"];);out center tags;'
SOURCES: dict[str, tuple[str, dict]] = {
    "plants.csv": ("https://raw.githubusercontent.com/wri/global-power-plant-database/master/output_database/global_power_plant_database.csv", {}),
    "nuclear.csv": ("https://raw.githubusercontent.com/cristianst85/GeoNuclearData/master/data/csv/denormalized/nuclear_power_plants.csv", {}),
    # The Internet Archive's copy: the USGS server often does not answer.
    "minerals.zip": ("https://web.archive.org/web/2021id_/https://mrdata.usgs.gov/major-deposits/ofr20051294.zip", {}),
    "centers.json": ("https://overpass-api.de/api/interpreter", {"data": OSM}),
    "oil.csv": (WIKIDATA, {"query": FIELDS.format("Q211748")}),
    "gas.csv": (WIKIDATA, {"query": FIELDS.format("Q1349255")}),
}
FUELS = {
    "Hydro": "hydro", "Solar": "solar", "Wind": "wind", "Gas": "gas", "Cogeneration": "gas", "Coal": "coal", "Petcoke": "coal",
    "Oil": "oil", "Geothermal": "geothermal", "Biomass": "biomass", "Waste": "biomass",
}
OTHER_CODES = {"KOS": "XKX"}
CLOSED = {"Maanshan"}  # nuclear plants shut for good since the list was made, in early 2024
NEAR = 1.5  # degrees from its coast, for what stands in the sea or just off a simplified border

Point = list  # [lat, lon, name, megawatts or mineral or None]
Places = dict[str, dict[str, list[Point]]]  # country -> kind -> points


class Finder:
    """The country at a place."""

    def __init__(self, features: list[dict]) -> None:
        self.rings = []
        for f in features:
            shape = f["geometry"]
            polygons = [shape["coordinates"]] if shape["type"] == "Polygon" else shape["coordinates"]
            for outline, *_ in polygons:
                xs, ys = [p[0] for p in outline], [p[1] for p in outline]
                self.rings.append((f["properties"]["iso3"], outline, (min(xs), min(ys), max(xs), max(ys))))

    def at(self, lat: float, lon: float) -> str | None:
        nearest, least = None, NEAR
        # Smallest first, so that Lesotho is not South Africa.
        for iso3, ring, (x0, y0, x1, y1) in sorted(self.rings, key=lambda r: (r[2][2] - r[2][0]) * (r[2][3] - r[2][1])):
            if not (x0 - NEAR < lon < x1 + NEAR and y0 - NEAR < lat < y1 + NEAR):
                continue
            if inside(ring, lon, lat):
                return iso3
            away = distance(ring, lon, lat)
            if away < least:
                nearest, least = iso3, away
        return nearest


def distance(ring: list, x: float, y: float) -> float:
    """From a place to the nearest point of an outline, in degrees of latitude."""
    narrow = math.cos(math.radians(y))
    points = [((px - x) * narrow, py - y) for px, py, *_ in ring]
    least = math.inf
    for (ax, ay), (bx, by) in zip(points, points[1:] + points[:1]):
        dx, dy = bx - ax, by - ay
        t = max(0, min(1, -(ax * dx + ay * dy) / ((dx * dx + dy * dy) or 1)))
        least = min(least, math.hypot(ax + t * dx, ay + t * dy))
    return least


def inside(ring: list, x: float, y: float) -> bool:
    found = False
    for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]):
        if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
            found = not found
    return found


def tidy(name: str) -> str:
    """Names in capitals only are written as other names are."""
    name = " ".join(name.split())
    return re.sub(r"[^\W\d_]{4,}", lambda w: w[0].capitalize(), name) if name.isupper() else name


def _point(lat: object, lon: object, name: str, extra: object) -> Point:
    return [round(float(lat), 3), round(float(lon), 3), tidy(name)[:80], extra]


def read_plants(text: str) -> list[tuple[str, str, Point]]:
    """Power plants of the World Resources Institute, without the nuclear ones, which it lists as of 2017."""
    return [
        (OTHER_CODES.get(r["country"], r["country"]), FUELS[r["primary_fuel"]],
         _point(r["latitude"], r["longitude"], r["name"], round(float(r["capacity_mw"]), 1)))
        for r in csv.DictReader(io.StringIO(text)) if r["primary_fuel"] in FUELS
    ]


def read_nuclear(text: str, finder: Finder) -> list[tuple[str, str, Point]]:
    """Plants with a reactor in operation. Reactors of one plant ("Doel-4") are added up."""
    plants: dict[str, list[dict]] = defaultdict(list)
    for r in csv.DictReader(io.StringIO(text)):
        name = re.sub(r"[-\s]+([A-Z]?\d+|[A-Z])$", "", re.sub(r"\s*\([^)]*\)", "", r["Name"]))
        name = re.sub(r"[-\s]\d$", "", name)  # "Leningrad 2" stands beside Leningrad
        if r["Status"] == "Operational" and r["Latitude"] and name not in CLOSED:
            plants[name].append(r)
    return [
        (finder.at(float(rs[0]["Latitude"]), float(rs[0]["Longitude"])), "nuclear",
         _point(rs[0]["Latitude"], rs[0]["Longitude"], name, float(sum(int(r["Capacity"] or 0) for r in rs))))
        for name, rs in plants.items()
    ]


def read_centers(text: str, finder: Finder) -> list[tuple[str, str, Point]]:
    found = []
    for e in json.loads(text)["elements"]:
        tags, place = e["tags"], e.get("center", e)
        if tags.get("man_made") in ("tower", "mast") or tags.get("building") == "construction":
            continue
        name = tags.get("name:en") or tags.get("name") or tags.get("operator") or ""
        found.append((finder.at(place["lat"], place["lon"]), "data", _point(place["lat"], place["lon"], name, None)))
    return found


def read_minerals(packed: bytes, finder: Finder) -> list[tuple[str, str, Point]]:
    """The table and the points of a shapefile, which are in the same order."""
    with zipfile.ZipFile(io.BytesIO(packed)) as z:
        table, shapes = (z.read(next(n for n in z.namelist() if n.endswith(end))) for end in (".dbf", ".shp"))
    count, start, size = struct.unpack("<IHH", table[4:12])
    columns, at, before = {}, 32, 1
    while table[at] != 13:
        columns[table[at : at + 11].split(b"\0")[0].decode()] = (before, table[at + 16])
        before += table[at + 16]
        at += 32
    found = []
    for i in range(count):
        cell = lambda c: table[(o := start + i * size + columns[c][0]) : o + columns[c][1]].decode("latin-1").strip()  # noqa: B023, E731
        lon, lat = struct.unpack("<dd", shapes[100 + 28 * i + 12 : 100 + 28 * i + 28])
        found.append((finder.at(lat, lon), "minerals", _point(lat, lon, cell("DEP_NAME"), cell("COMMODITY") or None)))
    return found


def read_fields(text: str, finder: Finder) -> list[tuple[str, str, Point]]:
    """Oil and gas fields from Wikidata. A field in two countries is given to the first."""
    fields, known = {}, all_countries()
    for r in csv.DictReader(io.StringIO(text)):
        if r["i"] in fields or not (at := re.fullmatch(r"Point\((\S+) (\S+)\)", r["c"])):
            continue
        lon, lat = float(at[1]), float(at[2])
        fields[r["i"]] = (r["iso"] if r["iso"] in known else finder.at(lat, lon), "fields", _point(lat, lon, r["n"], None))
    return list(fields.values())


def gather(found: list[tuple[str | None, str, Point]]) -> Places:
    """By country and kind, largest first. What lies in no known country is left out."""
    known, places = all_countries(), defaultdict(lambda: defaultdict(list))
    for iso3, kind, point in found:
        if iso3 in known:
            places[iso3][kind].append(point)
    size = lambda p: (-p[3] if isinstance(p[3], float) else 0, not p[2], p[2])  # noqa: E731
    return {c: {k: sorted(places[c][k], key=size) for k in KINDS if places[c][k]} for c in sorted(places)}


def download(folder: Path) -> dict[str, bytes]:
    with httpx.Client(headers=AGENT, timeout=120, follow_redirects=True) as client:
        for name, (url, params) in SOURCES.items():
            if not (folder / name).exists():
                resp = client.get(url, params=params or None, headers={"Accept": "text/csv"} if url == WIKIDATA else {})
                resp.raise_for_status()
                (folder / name).write_bytes(resp.content)
    return {name: (folder / name).read_bytes() for name in SOURCES}


def main(folder: Path) -> None:
    files = download(folder)
    text = lambda name: files[name].decode("utf-8-sig")  # noqa: E731
    finder = Finder(json.loads(SHAPES.read_text())["features"])
    oil_and_gas = {tuple(f[2][:3]): f for name in ("oil.csv", "gas.csv") for f in read_fields(text(name), finder)}
    places = gather([
        *read_plants(text("plants.csv")), *read_nuclear(text("nuclear.csv"), finder), *read_centers(text("centers.json"), finder),
        *read_minerals(files["minerals.zip"], finder), *oil_and_gas.values(),
    ])
    PATH.write_text(json.dumps(places, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for kind in KINDS:
        print(kind, sum(len(c.get(kind, [])) for c in places.values()))


if __name__ == "__main__":
    if len(sys.argv) > 1:
        main(Path(sys.argv[1]))
    else:
        with tempfile.TemporaryDirectory() as temporary:
            main(Path(temporary))
