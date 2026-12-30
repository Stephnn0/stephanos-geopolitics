"""VIEWS conflict forecasts."""

import json

import httpx
import pytest

from app.sources.views import latest_run, parse_views


def test_the_newest_run_wins_across_a_new_year():
    runs = ["d_2021_02_01", "fatalities002_2025_12_t01", "fatalities003_2025_12_t01",
            "fatalities003_2026_01_t01", "fatalities003_2026_01_t02", "escwa_2027_01_01"]
    assert latest_run(json.dumps({"runs": runs}).encode()) == "fatalities003_2026_01_t02"
    assert latest_run(json.dumps({"runs": runs[:3]}).encode()) == "fatalities003_2025_12_t01"


def test_no_known_run_is_an_error():
    with pytest.raises(ValueError):
        latest_run(b'{"runs": ["other_2026_01_01"]}')


def body(rows, **page):
    return json.dumps({"page_count": 1, **page, "data": rows}).encode()


def row(iso3, year, month, mean, chance):
    return {"isoab": iso3, "name": iso3, "year": year, "month": month, "main_mean": mean, "main_dich": chance}


def test_forecast_months_per_country_in_order():
    parsed = parse_views([body([row("UKR", 2027, 1, 900.04, 0.99), row("UKR", 2026, 12, 1000.0, 1.0),
                                row("ZZZ", 2027, 1, 5, 0.1)])])
    assert parsed == {"UKR": [{"month": "2026-12", "deaths": 1000.0, "chance": 1.0},
                              {"month": "2027-01", "deaths": 900.0, "chance": 0.99}]}


def test_a_split_or_empty_answer_is_an_error():
    """A second page would mean countries silently missing."""
    with pytest.raises(ValueError):
        parse_views([body([row("UKR", 2027, 1, 1, 0.5)], page_count=2)])
    with pytest.raises(ValueError):
        parse_views([body([])])


def views(request):
    if request.url.path == "/":
        return httpx.Response(200, json={"runs": ["fatalities003_2026_11_t01"]})
    assert request.url.path == "/fatalities003_2026_11_t01/cm/sb"
    rows = [row(c, 2000 + y, 1, 10, p) for y, p in ((20, 0.9), (90, 0.4)) for c in ("UKR",)]
    return httpx.Response(200, content=body([*rows, row("FRA", 2090, 1, 0, 0.0), row("SDN", 2090, 1, 30, 0.8)]))


def test_country_forecast_leaves_out_months_that_have_passed(online):
    online.replies["api.viewsforecasting.org"] = views
    reply = online.get("/api/country/UKR/forecast").json()
    assert reply["months"] == [{"month": "2090-01", "deaths": 10, "chance": 0.4}]
    assert reply["stale"] is False and reply["fetched_at"].endswith("Z")
    assert online.get("/api/country/XKX/forecast").json()["months"] == []


def test_all_forecasts_highest_chance_first(online):
    online.replies["api.viewsforecasting.org"] = views
    rows = online.get("/api/forecasts").json()["countries"]
    assert [(r["name"], r["chance"]) for r in rows] == [("Sudan", 0.8), ("Ukraine", 0.4), ("France", 0.0)]


def test_forecasts_unavailable(online):
    assert online.get("/api/forecasts").status_code == 503
    assert online.get("/api/country/UKR/forecast").status_code == 503
    assert online.get("/api/country/ZZZ/forecast").status_code == 404
