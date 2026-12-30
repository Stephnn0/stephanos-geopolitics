"""Every country on one figure, sorted by the eight building blocks."""

import json

import httpx

from app.factbook import BLOCKS
from app.sources.rankings import METRICS, rank


def test_every_block_has_a_figure_and_keys_are_unique():
    assert {m.block for m in METRICS} == set(BLOCKS) - {"history"}  # history is told, not ranked
    assert len({m.key for m in METRICS}) == len(METRICS)


def test_highest_first_and_old_values_left_out():
    table = {"USA": [3.0, 2025], "CHN": [9.0, 2024], "ERI": [99.0, 2011], "FRA": [3.0, 2025]}
    got = rank(table)
    assert [(c["iso3"], c["rank"]) for c in got] == [("CHN", 1), ("FRA", 2), ("USA", 2)]
    assert got[0]["name"] == "China" and got[0]["year"] == 2024


def test_route(online):
    rows = [{"countryiso3code": "KEN", "date": "2024", "value": 35.0}, {"countryiso3code": "AFE", "date": "2024", "value": 1.0}]
    online.replies["api.worldbank.org"] = httpx.Response(200, content=json.dumps([{}, rows]).encode())
    got = online.get("/api/rankings/internet").json()
    assert got["metric"]["block"] == "technology" and [c["iso3"] for c in got["countries"]] == ["KEN"]
    assert [m["key"] for m in got["metrics"]] == [m.key for m in METRICS]
    assert online.get("/api/rankings/nothing").status_code == 404


def test_about_route(client):
    got = client.get("/api/country/KEN/about").json()
    assert got["name"] == "Kenya" and got["as_of"] == "2026-01-22" and "leaders_page" not in got
    assert client.get("/api/country/REU/about").status_code == 404
