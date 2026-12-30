"""Straits and canals: usual traffic, and conflict news close by."""

import json

import httpx
import pytest

from app.db import conflicts_near
from app.geo import distance_km
from app.sources.portwatch import parse_chokepoints

SUEZ = {"portid": "chokepoint1", "portname": "Suez Canal", "lat": 30.593, "lon": 32.437,
        "vessel_count_total": 19787, "vessel_count_tanker": 6418}


def body(*rows):
    return json.dumps({"features": [{"attributes": r} for r in rows]}).encode()


def test_distance():
    assert distance_km(0, 0, 0, 1) == pytest.approx(111.2, abs=0.1)
    assert distance_km(51.5, -0.13, 48.86, 2.35) == pytest.approx(343, abs=3)  # London to Paris


def test_distance_across_the_date_line():
    assert distance_km(0, 179.5, 0, -179.5) == pytest.approx(111.2, abs=0.1)


def test_yearly_counts_become_ships_a_day_busiest_first():
    small = {**SUEZ, "portid": "c2", "portname": "Small", "vessel_count_total": 365, "vessel_count_tanker": None}
    assert parse_chokepoints([body(small, SUEZ)]) == [
        {"id": "chokepoint1", "name": "Suez Canal", "lat": 30.593, "lon": 32.437,
         "ships_per_day": 54.2, "tankers_per_day": 17.6},
        {"id": "c2", "name": "Small", "lat": 30.593, "lon": 32.437, "ships_per_day": 1.0, "tankers_per_day": None},
    ]


def test_an_error_sent_with_status_200_is_an_error():
    with pytest.raises(ValueError):
        parse_chokepoints([b'{"error": {"code": 499, "message": "Token Required"}}'])
    with pytest.raises(ValueError):
        parse_chokepoints([body()])


def test_conflict_news_within_300_km_counts(seed):
    # At the equator a degree of longitude is 111.19 km: 2.689 degrees is 299 km, 2.707 is 301 km
    seed.add(2, lat=0, lon=2.689, quad_class=4, precise=True, mentions=5)
    seed.add(1, lat=0, lon=-2.689, quad_class=3, precise=True, mentions=9)
    seed.add(1, lat=0, lon=2.707, quad_class=4, precise=True)
    seed.add(1, lat=0, lon=0, quad_class=1, precise=True)  # cooperation
    seed.add(1, lat=0, lon=0, quad_class=4, precise=False)  # only a country's center point
    seed.add(1, ago=30, lat=0, lon=0, quad_class=4, precise=True)
    count, top = conflicts_near(seed.conn, "24h", 0, 0, 300)
    assert (count, [e["id"] for e in top]) == (3, [3, 2, 1])
    assert conflicts_near(seed.conn, "3d", 0, 0, 300)[0] == 4


def test_conflict_news_across_the_date_line(seed):
    seed.add(1, lat=66, lon=179.9, quad_class=4, precise=True)
    assert conflicts_near(seed.conn, "24h", 66, -179.9, 300)[0] == 1


def test_chokepoints_route_most_conflict_news_first(online, seed):
    quiet = {**SUEZ, "portid": "c2", "portname": "Quiet", "lat": -50, "vessel_count_total": 99999}
    online.replies["services9.arcgis.com"] = httpx.Response(200, content=body(quiet, SUEZ))
    seed.add(2, lat=30.6, lon=32.4, quad_class=4, precise=True)
    reply = online.get("/api/chokepoints?window=24h").json()
    points = reply["chokepoints"]
    assert [(p["name"], p["nearby_conflicts"]) for p in points] == [("Suez Canal", 2), ("Quiet", 0)]
    assert points[0]["events"][0]["outlets"] == 1
    assert online.get("/api/chokepoints?window=2h").status_code == 422


def test_chokepoints_unavailable(online):
    assert online.get("/api/chokepoints?window=24h").status_code == 503
