"""Country profiles: separate domains, never one total."""

import json

import httpx
import pytest

from app.sources.profile import build, displaced_people, parse_unhcr, parse_worldbank


def wb(*rows):
    return json.dumps([{"page": 1}, [
        {"countryiso3code": c, "date": str(y), "value": v} for c, y, v in rows
    ]]).encode()


def unhcr(*rows, pages=1):
    items = [{"coo_iso": c, "year": y, "refugees": r, "idps": i} for c, y, r, i in rows]
    return json.dumps({"maxPages": pages, "items": items}).encode()


def test_world_bank_keeps_countries_not_groups():
    body = wb(("AFE", 2025, 9.0), ("", 2025, 1.0), ("USA", 2025, 3.0), ("CUB", 2020, None))
    assert parse_worldbank([body]) == {"USA": [3.0, 2025]}


def test_unhcr_reads_numbers_sent_as_text_and_uses_the_newest_year():
    body = unhcr(("SDN", 2024, 5, 6), ("SDN", 2025, "7", "0"), ("AFG", 2024, 2671560, "-"), ("UNK", 2025, 1, 1))
    assert parse_unhcr([body]) == {
        "refugees": {"SDN": [7, 2025], "AFG": [2671560, 2024]}, "displaced": {},
    }


def test_unhcr_zero_is_unknown_not_none():
    """UNHCR counts only people it helps, so 0 often means that nobody counted."""
    parsed = parse_unhcr([unhcr(("PSE", 2024, 9, 4), ("PSE", 2025, 9, 0), ("SDN", 2025, 1, 5))])
    assert parsed["displaced"] == {"SDN": [5, 2025]}  # nor is an older year passed off as current


def test_a_second_unhcr_page_is_an_error():
    with pytest.raises(ValueError):
        parse_unhcr([unhcr(("SDN", 2025, 1, 1), pages=2)])


TABLES = {
    "NY.GDP.MKTP.PP.KD": {"USA": [30.0, 2025], "CHN": [40.0, 2025], "FRA": [5.0, 2025], "ERI": [90.0, 2011]},
    "displaced": {"SDN": [7, 2026]},
}


def metric(profile, label):
    return next(m for d in profile["domains"] for m in d["metrics"] if m["label"] == label)


def test_a_metric_shows_value_year_and_rank():
    assert metric(build("USA", TABLES), "Size of economy (GDP, PPP)") == {
        "label": "Size of economy (GDP, PPP)", "unit": "US$", "value": 30.0, "year": 2025, "rank": 2, "of": 3,
    }


def test_missing_values_are_null_not_zero():
    taiwan = build("TWN", TABLES)
    assert {(m["value"], m["rank"]) for d in taiwan["domains"] for m in d["metrics"]} == {(None, None)}


def test_an_old_value_is_shown_but_not_ranked():
    eritrea = metric(build("ERI", TABLES), "Size of economy (GDP, PPP)")
    assert (eritrea["value"], eritrea["year"], eritrea["rank"]) == (90.0, 2011, None)


def test_five_domains_and_no_total():
    profile = build("USA", TABLES)
    assert [d["key"] for d in profile["domains"]] == [
        "economy", "military", "dependence", "stability", "displacement"]
    assert set(profile) == {"iso3", "iso2", "name", "continent", "domains"}


def sources(online, unhcr_reply=None):
    online.replies["api.worldbank.org"] = lambda r: httpx.Response(200, content=wb(("USA", 2025, 3.0), ("CHN", 2025, 4.0)))
    online.replies["api.unhcr.org"] = unhcr_reply or httpx.Response(200, content=unhcr(("CHN", 2026, 9, "0")))


def test_profile_route_keeps_the_order_asked_for(online):
    sources(online)
    body = online.get("/api/profile?iso3=USA,CHN").json()
    assert [c["name"] for c in body["countries"]] == ["United States", "China"]
    assert metric(body["countries"][1], "Refugees from here")["value"] == 9
    assert (body["stale"], body["missing"]) == (False, [])


def test_one_source_down_leaves_the_rest(online):
    sources(online, httpx.Response(500))
    body = online.get("/api/profile?iso3=USA").json()
    assert body["missing"] == ["UNHCR"]
    assert metric(body["countries"][0], "Military spending")["value"] == 3.0


@pytest.mark.parametrize("query,status", [
    ("USA,CHN,FRA,DEU,GBR", 422), ("", 422), ("USA,USA", 422), ("USA,ZZZ", 404),
])
def test_profile_takes_one_to_four_known_countries(online, query, status):
    sources(online)
    assert online.get(f"/api/profile?iso3={query}").status_code == status


def test_profile_unavailable(online):
    assert online.get("/api/profile?iso3=USA").status_code == 503


def test_the_saved_unhcr_copy_survives_new_year():
    assert displaced_people(2026).key == displaced_people(2027).key
