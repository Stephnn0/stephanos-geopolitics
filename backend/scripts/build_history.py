"""Build the 20 history maps in frontend/public/history. Needs network; run via `make atlas`.

Shapes are projected (Equal Earth, so sizes compare fairly), rounded to one grid and written
as SVG paths. Rounding every point the same way keeps shared borders shared.
"""

from __future__ import annotations

import io
import json
import lzma
import math
import tarfile
from collections import defaultdict
from pathlib import Path
from typing import NamedTuple

import httpx

from scripts.atlas_data import (
    APPROXIMATE, BASEMAPS, CSHAPES, FIXES, LINES, MAPS, NAMES, OWNERS, RENAME,
)

COMMIT = "2bc211ee968eef5706857a171e68c199ae47c80f"
BASEMAP_URL = f"https://raw.githubusercontent.com/aourednik/historical-basemaps/{COMMIT}/geojson/world_{{}}.geojson"
CSHAPES_URL = "https://cran.r-project.org/src/contrib/cshapes_2.0.tar.gz"
CSHAPES_FILE = "cshapes/inst/extdata/cshapes_2_gw.topojson.xz"
OUT = Path(__file__).resolve().parents[2] / "frontend" / "public" / "history"

A1, A2, A3, A4 = 1.340264, -0.081106, 0.000893, 0.003796  # Equal Earth coefficients
WIDTH = 4000
EARTH_KM = 6371.0
LAND = "bc3000"  # its shapes cover all land with few borders; drawn under the modern maps
SLOTS = 8  # distinct map colors


def _equal_earth(lon: float, lat: float) -> tuple[float, float]:
    t = math.asin(math.sqrt(3) / 2 * math.sin(math.radians(lat)))
    t2, t6 = t * t, t**6
    x = 2 * math.sqrt(3) * math.radians(lon) * math.cos(t)
    x /= 3 * (9 * A4 * t6 * t2 + 7 * A3 * t6 + 3 * A2 * t2 + A1)
    return x, A4 * t**9 + A3 * t**7 + A2 * t**3 + A1 * t


X_MAX, Y_MAX = _equal_earth(180, 0)[0], _equal_earth(0, 90)[1]
SCALE = WIDTH / (2 * X_MAX)
HEIGHT = 2 * Y_MAX * SCALE


def project(lon: float, lat: float) -> tuple[float, float]:
    """Degrees -> map units, with y growing downwards."""
    x, y = _equal_earth(lon, lat)
    return (x + X_MAX) * SCALE, (Y_MAX - y) * SCALE


def _ring_area(ring: list) -> float:
    total = 0.0
    for a, b in zip(ring, ring[1:]):
        total += math.radians(b[0] - a[0]) * (
            2 + math.sin(math.radians(a[1])) + math.sin(math.radians(b[1]))
        )
    return abs(total) * EARTH_KM**2 / 2


def area(polygons: list) -> float:
    """km2 on the globe, holes subtracted."""
    return sum(_ring_area(p[0]) - sum(map(_ring_area, p[1:])) for p in polygons if p)


def grid(points: list) -> list[tuple[int, int]]:
    """Projected and rounded, without repeats."""
    out: list[tuple[int, int]] = []
    for p in points:
        x, y = project(p[0], p[1])
        q = (round(x), round(y))
        if not out or out[-1] != q:
            out.append(q)
    return out


def path(polygons: list) -> str:
    """SVG path data in relative steps; rings that collapse on the grid are dropped."""
    parts = []
    for ring in (r for p in polygons for r in p):
        pts = grid(ring)
        if pts and pts[0] == pts[-1]:
            pts.pop()
        if len(set(pts)) < 3:
            continue
        steps = [f"{b[0] - a[0]} {b[1] - a[1]}" for a, b in zip(pts, pts[1:])]
        parts.append(f"M{pts[0][0]} {pts[0][1]}l{' '.join(steps)}z")
    return "".join(parts).replace(" -", "-")


def _depth(x: float, y: float, ring: list) -> float:
    """Distance from a point to the ring's edge; negative when the point is outside."""
    inside, nearest = False, math.inf
    for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
            inside = not inside
        length = (bx - ax) ** 2 + (by - ay) ** 2 or 1
        t = max(0, min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length))
        nearest = min(nearest, math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)))
    return nearest if inside else -nearest


def label_point(polygons: list, steps: int = 24) -> tuple[float, float]:
    """The roomiest spot in the largest polygon, in map units."""
    ring = grid(max(polygons, key=lambda p: _ring_area(p[0]))[0])
    xs, ys = [p[0] for p in ring], [p[1] for p in ring]
    spots = [
        (min(xs) + (max(xs) - min(xs)) * (i + 0.5) / steps, min(ys) + (max(ys) - min(ys)) * (j + 0.5) / steps)
        for i in range(steps) for j in range(steps)
    ]
    return max(spots, key=lambda s: _depth(*s, ring))


def without_antarctica(polygons: list) -> list:
    return [p for p in polygons if p and max(pt[1] for pt in p[0]) > -60]


class Territory(NamedTuple):
    name: str | None
    ruler: str | None
    polygons: list


def from_basemap(raw: dict, map_id: str) -> list[Territory]:
    """Features of one historical-basemaps file, with labels fixed."""
    fixes = FIXES.get(map_id, {})

    def fix(label: str | None) -> str | None:
        label = (label or "").strip()
        return (fixes[label] if label in fixes else RENAME.get(label, label)) or None

    found = []
    for f in raw["features"]:
        if not f["geometry"]:
            continue
        coords = f["geometry"]["coordinates"]
        polygons = coords if f["geometry"]["type"] == "MultiPolygon" else [coords]
        name = fix(f["properties"]["NAME"])
        ruler = fix(f["properties"]["SUBJECTO"]) or name
        found.append(Territory(name, ruler if name else None, without_antarctica(polygons)))
    return found


def _decode(topo: dict, geometry: dict) -> list:
    """TopoJSON geometry -> polygons. Neighbours reuse the same arcs, forwards or backwards."""

    def ring(indexes: list[int]) -> list:
        points: list = []
        for i in indexes:
            arc = topo["arcs"][i] if i >= 0 else topo["arcs"][~i][::-1]
            points += arc[1:] if points else arc
        return points

    polygons = geometry["arcs"] if geometry["type"] == "MultiPolygon" else [geometry["arcs"]]
    return [[ring(r) for r in p] for p in polygons]


def from_cshapes(topo: dict, map_id: str, date: str) -> list[Territory]:
    """States and dependent territories on `date`, each with the state that owned it."""
    names = {**NAMES["*"], **NAMES.get(map_id, {})}
    shapes = [
        g for g in next(iter(topo["objects"].values()))["geometries"]
        if g["properties"]["start"] <= date <= g["properties"]["end"]
    ]
    by_code = {str(g["properties"]["gwcode"]): g["properties"]["country_name"] for g in shapes}
    found = []
    for g in shapes:
        p = g["properties"]
        name = names.get(p["country_name"], p["country_name"])
        owner = by_code.get(str(p["owner"])) if p["status"] != "independent" else None
        ruler = OWNERS.get(map_id, {}).get(name) or (names.get(owner, owner) if owner else name)
        found.append(Territory(name, ruler, without_antarctica(_decode(topo, g))))
    return found


def line_of(power: str) -> str:
    return next((line for line, names in LINES.items() if power in names), power)


def assign_colors(maps: list[list[str]]) -> dict[str, int]:
    """One color slot per lineage, never shared by two lineages on the same map."""
    rivals: dict[str, set[str]] = defaultdict(set)
    for names in maps:
        for n in names:
            rivals[n] |= set(names) - {n}
    colors: dict[str, int] = {}

    def place() -> bool:
        left = [n for n in rivals if n not in colors]
        if not left:
            return True
        taken = {n: {colors[r] for r in rivals[n] if r in colors} for n in left}
        n = max(left, key=lambda k: (len(taken[k]), len(rivals[k])))  # most constrained first
        used = list(colors.values())
        for c in sorted(set(range(SLOTS)) - taken[n], key=used.count):
            colors[n] = c
            if place():
                return True
            del colors[n]
        return False

    if not place():
        raise ValueError(f"{SLOTS} colors are not enough")
    return colors


def label(year: int) -> str:
    return f"{-year} BC" if year < 0 else f"{year} AD" if year < 1000 else str(year)


TOP, BOTTOM = project(0, 84)[1], project(0, -57)[1]  # drawn: the far north to Cape Horn


def _percent(x: float, y: float) -> list[float]:
    """Map units -> percent of the drawn area, for placing labels over it."""
    return [round(100 * x / WIDTH, 1), round(100 * (y - TOP) / (BOTTOM - TOP), 1)]


def build(entry: dict, territories: list[Territory], colors: dict[str, int]) -> tuple[dict, dict]:
    """(index entry, map file) for one year."""
    sizes: dict[str, float] = defaultdict(float)
    held: dict[str, list] = defaultdict(list)
    joined: dict[tuple, list] = defaultdict(list)
    for t in territories:
        joined[t.name, t.ruler] += t.polygons
        if t.ruler:
            sizes[t.ruler] += area(t.polygons) / 1e6
            held[t.ruler] += t.polygons
    if missing := [p for p in entry["powers"] if p not in sizes]:
        raise ValueError(f"{entry['id']}: not in the source: {missing}")
    ranked = sorted(entry["powers"], key=lambda p: -sizes[p])
    shapes = [
        {"name": name, "power": ranked.index(ruler) if ruler in ranked else None, "ruler": ruler, "d": d}
        for (name, ruler), polygons in joined.items()
        if (d := path(polygons))
    ]
    year = int(entry["id"])
    modern = "date" in entry
    meta = {
        "id": entry["id"], "year": year, "label": label(year), "title": entry["title"],
        "text": entry["text"], "note": entry.get("note") or ("" if modern else APPROXIMATE),
        "source": CSHAPES if modern else BASEMAPS,
        "powers": [
            {"name": p, "line": line_of(p), "color": colors[line_of(p)], "area": round(sizes[p], 2),
             "at": _percent(*label_point(held[p]))}
            for p in ranked
        ],
    }
    return meta, {"shapes": shapes}


def main() -> None:
    colors = assign_colors([[line_of(p) for p in m["powers"]] for m in MAPS])
    index = []
    OUT.mkdir(parents=True, exist_ok=True)
    with httpx.Client(timeout=90, follow_redirects=True) as client:
        archive = client.get(CSHAPES_URL).raise_for_status().content
        with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
            topo = json.loads(lzma.decompress(tar.extractfile(CSHAPES_FILE).read()))
        raw = client.get(BASEMAP_URL.format(LAND)).raise_for_status().json()
        land = Territory(None, None, [p for t in from_basemap(raw, "") for p in t.polygons])
        for entry in MAPS:
            if "date" in entry:
                territories = [land, *from_cshapes(topo, entry["id"], entry["date"])]
            else:
                raw = client.get(BASEMAP_URL.format(entry["file"])).raise_for_status().json()
                territories = from_basemap(raw, entry["id"])
            meta, shapes = build(entry, territories, colors)
            index.append(meta)
            text = json.dumps(shapes, separators=(",", ":"), ensure_ascii=False)
            (OUT / f"{entry['id']}.json").write_text(text, encoding="utf-8")
            print(meta["label"], f"{len(text) // 1000} kB", [(p["name"], p["area"]) for p in meta["powers"]])
    view = [0, round(TOP), WIDTH, round(BOTTOM - TOP)]
    (OUT / "index.json").write_text(
        json.dumps({"viewBox": view, "maps": index}, ensure_ascii=False, indent=1), encoding="utf-8"
    )


if __name__ == "__main__":
    main()
