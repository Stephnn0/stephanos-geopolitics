"""The Geopolitical Risk index workbook."""

from pathlib import Path

import httpx
import pytest

from app.sources.gpr import parse_gpr

XLS = (Path(__file__).parent / "fixtures" / "gpr.xls").read_bytes()


def test_months_since_1985_with_threats_and_acts():
    assert parse_gpr([XLS])["world"] == [
        {"month": "1985-01", "risk": 102.2, "threats": 107.6, "acts": 89.6},
        {"month": "2026-11", "risk": 119.0, "threats": 133.4, "acts": 113.3},
    ]


def test_known_countries_only():
    assert parse_gpr([XLS])["countries"] == {
        "USA": [{"month": "1985-01", "value": 2.57}, {"month": "2026-11", "value": 3.11}]
    }


def test_a_web_page_is_an_error():
    with pytest.raises(Exception):
        parse_gpr([b"<html></html>"])


def test_risk_route_for_the_world_and_a_country(online):
    online.replies["www.matteoiacoviello.com"] = httpx.Response(200, content=XLS)
    world = online.get("/api/risk").json()
    assert (len(world["world"]), world["available"]) == (2, ["USA"])
    assert online.get("/api/risk?iso3=USA").json()["country"][0]["value"] == 2.57
    assert online.get("/api/risk?iso3=FRA").json()["country"] is None
    assert online.get("/api/risk?iso3=ZZZ").status_code == 404
