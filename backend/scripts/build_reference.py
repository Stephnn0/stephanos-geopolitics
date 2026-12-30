"""Generate bundled reference data. Needs network; run rarely via `make reference`.

Writes:
  backend/app/data/countries.csv        iso3,iso2,fips,name,continent   (from GeoNames countryInfo.txt)
  backend/app/data/un_votes.csv         iso3,year,position              (from Harvard Dataverse)
  frontend/public/countries.geojson     properties: iso3, name (from Natural Earth 50m)
"""

from __future__ import annotations

import csv
import io
import json
from pathlib import Path

import httpx

from app.countries import all_countries

GEONAMES_URL = "https://download.geonames.org/export/dump/countryInfo.txt"
NATURAL_EARTH_URL = (
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/"
    "geojson/ne_50m_admin_0_countries.geojson"
)

UN_VOTES_URL = "https://dataverse.harvard.edu/api/access/datafile/14098429"  # CC0

ROOT = Path(__file__).resolve().parents[2]
CSV_OUT = ROOT / "backend" / "app" / "data" / "countries.csv"
UN_OUT = ROOT / "backend" / "app" / "data" / "un_votes.csv"
GEOJSON_OUT = ROOT / "frontend" / "public" / "countries.geojson"

# FIPS 10-4 codes GDELT emits that GeoNames does not list (GeoNames gives Palestine only "WE").
EXTRA_FIPS = [("PSE", "PS", "GZ", "Palestinian Territory", "AS")]

# Dissolved entities GeoNames still lists; they would show up as "countries" in the API.
DROPPED_ISO3 = {"SCG", "ANT"}  # Serbia and Montenegro, Netherlands Antilles

COORD_DECIMALS = 3  # ~100 m; keeps the bundled file small


def parse_country_info(text: str) -> list[tuple[str, str, str, str, str]]:
    """GeoNames countryInfo.txt -> rows of (iso3, iso2, fips, name, continent code)."""
    rows = []
    for line in text.splitlines():
        if not line or line.startswith("#"):
            continue
        cols = line.split("\t")
        iso2, iso3, fips, name = cols[0], cols[1], cols[3], cols[4].strip()
        if iso3 not in DROPPED_ISO3:
            rows.append((iso3, iso2, fips, name, cols[8]))
    return rows + EXTRA_FIPS


def shape_iso3(props: dict) -> str:
    """ISO_A3_EH, or ADM0_A3 when that is -99; Natural Earth's KOS becomes XKX."""
    code = props["ISO_A3_EH"]
    if code == "-99":
        code = props["ADM0_A3"]
    return "XKX" if code == "KOS" else code


def _round(coords):
    if isinstance(coords[0], (int, float)):
        return [round(c, COORD_DECIMALS) for c in coords]
    return [_round(c) for c in coords]


def slim_geojson(data: dict) -> dict:
    """Keep only geometry plus iso3 and name properties."""
    features = []
    for f in data["features"]:
        geom = dict(f["geometry"])
        geom["coordinates"] = _round(geom["coordinates"])
        props = {"iso3": shape_iso3(f["properties"]), "name": f["properties"]["NAME"]}
        features.append({"type": "Feature", "properties": props, "geometry": geom})
    return {"type": "FeatureCollection", "features": features}


def parse_un_votes(text: str) -> list[tuple[str, int, float]]:
    """Bailey, Strezhnev and Voeten's ideal points -> (iso3, year, position), latest year only."""
    rows = [r for r in csv.DictReader(io.StringIO(text)) if r["IdealPointFP"] not in ("", "NA")]
    latest = max(int(r["year"]) for r in rows)
    known = all_countries()
    return sorted(
        (r["iso3c"], latest, round(float(r["IdealPointFP"]), 3))
        for r in rows
        if int(r["year"]) == latest and r["iso3c"] in known
    )


def write_un_votes(text: str) -> None:
    with UN_OUT.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh)
        writer.writerow(["iso3", "year", "position"])
        writer.writerows(parse_un_votes(text))


def main() -> None:
    with httpx.Client(timeout=60, follow_redirects=True) as client:
        info = client.get(GEONAMES_URL)
        info.raise_for_status()
        shapes = client.get(NATURAL_EARTH_URL)
        shapes.raise_for_status()
        votes = client.get(UN_VOTES_URL)
        votes.raise_for_status()

    rows = parse_country_info(info.text)
    CSV_OUT.parent.mkdir(parents=True, exist_ok=True)
    with CSV_OUT.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh)
        writer.writerow(["iso3", "iso2", "fips", "name", "continent"])
        writer.writerows(rows)

    write_un_votes(votes.text)  # after countries.csv, which says which codes are known

    GEOJSON_OUT.parent.mkdir(parents=True, exist_ok=True)
    slim = slim_geojson(shapes.json())
    GEOJSON_OUT.write_text(json.dumps(slim, separators=(",", ":")), encoding="utf-8")

    print(f"wrote {len(rows)} rows -> {CSV_OUT.relative_to(ROOT)}")
    print(f"wrote {len(slim['features'])} shapes -> {GEOJSON_OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
