"""Stored places, companies and history: making them from their sources, then the bundled files."""

from app.countries import all_countries
from app.stored import companies, company_sites, domain_of, places, stored, timeline
from scripts.build_companies import QUERIES, build as build_companies
from scripts.build_places import cities, lighter, peaks
from scripts.build_timeline import build as build_timeline, day, founding
from scripts.wikidata import point
from tests.test_resources import finder


def city(name, people, capital=False, iso3="FRA"):
    kind = "Admin-0 capital" if capital else "Populated place"
    return {"properties": {"adm0_a3": iso3, "latitude": 42, "longitude": 42, "name": name, "pop_max": people, "featurecla": kind}}


def test_the_capital_comes_first_then_the_largest_city():
    got = cities([city("Big", 900), city("Seat", 5, True), city("Small", 100), city("Lost", 7, iso3="???")], finder)
    assert [(c[2], c[4]) for c in got["FRA"]] == [("Seat", True), ("Big", False), ("Small", False), ("Lost", False)]


def test_peaks_are_placed_by_their_coordinates():
    peak = lambda name, m, kind="mountain": {"properties": {"name": name, "elevation": m, "featurecla": kind}, "geometry": {"coordinates": [42, 42]}}  # noqa: E731
    assert peaks([peak("Low", 10), peak("High", 20), peak("Hole", -5, "depression")], finder) == {"FRA": [[42, 42, "High", 20], [42, 42, "Low", 10]]}


def test_lighter_rounds_and_drops_points_that_fall_together():
    assert lighter([[[1.001, 2], [1.002, 2], [3, 4.567]]]) == [[[1.0, 2], [3, 4.57]]]


def firm(id_, name, fame, field, iso="FRA", born="1990-01-01", site="https://www.a.com/x"):
    return {"c": id_, "n": name, "iso": iso, "s": str(fame), "f": f"http://x/{field}", "site": site, "born": born}


def answers_for(**given):
    return {name: given.get(name.split("-")[0], []) if name.endswith("P452") else [] for name in QUERIES}


def test_companies_are_listed_by_fame_and_size_with_sound_figures_only():
    money = lambda c, v, cur, d: {"c": c, "v": v, "cur": cur, "d": d}  # noqa: E731
    got = build_companies(answers_for(
        main=[firm("a", "Known", 60, "Q880371"), firm("a", "Known", 60, "Q2986369", born="1980-01-01"), firm("b", "Rich", 50, "Q2401742"), firm("c", "Away", 9, "Q75", "ZZZ")],
        revenue=[money("b", "9e9", "EUR", "2024-12-31"), money("b", "1", "EUR", "2019-12-31"), money("a", "11.5", "USD", "2024-12-31"), money("a", "5", "USD", "http://unknown")],
        staff=[{"c": "a", "v": "40", "d": "2023-01-01"}, {"c": "b", "v": "7", "d": "2001-01-01"}],
    ), {"EUR": {2023: 0.9}})
    rich, known = got["FRA"]
    assert (rich["name"], rich["revenue"], rich["staff"]) == ("Rich", [10_000_000_000, 2024], None)
    assert known == {"name": "Known", "field": "Chips", "since": 1980, "domain": "a.com", "revenue": None, "staff": [40, 2023]}


def test_one_field_does_not_fill_the_list():
    got = build_companies(answers_for(main=[firm(str(i), f"Game {i}", 50 - i, "Q210167") for i in range(9)] + [firm("t", "Phone", 5, "Q2401742")]), {})
    assert [c["field"] for c in got["FRA"]] == ["Games"] * 4 + ["Telecoms"]


def event(i="e1", n="war of x", iso="FRA", d="1900-05-01T00:00:00Z", e="", s="30", at="", p=""):
    return {"i": i, "n": n, "iso": iso, "d": d, "e": e, "s": s, "at": at, "p": p}


def test_dates_say_only_what_is_known():
    assert [day(d) for d in ("1914-07-28T00:00:00Z", "1857-01-01T00:00:00Z", "-0480-01-01T00:00:00Z", "http://unknown")] == ["1914-07-28", "1857", None, None]
    assert point("Point(2.5 48)") == (48.0, 2.5) and point("") is None


def test_founding_dates_become_events():
    got = founding("12 December 1963 (from the UK); 1066 (Norman conquest); 660 BC (mythical founding)")
    assert [(e["start"], e["name"]) for e in got] == [("1963-12-12", "Independence from the UK"), ("1066", "Norman conquest")]


def test_an_event_goes_to_every_country_in_it_and_weighs_less_in_each():
    shared = [event("w", "world war", iso, e="1905-01-01T00:00:00Z", s="60") for iso in ("FRA", "DEU", "GBR", "ITA", "ESP", "PRT", "NLD", "BEL")]
    own = [event("o", "own war", s="50"), event("q", "quake", "", at="Point(42 42)", s="9"), event("n", "nowhere", "", s="99")]
    got = build_timeline({"war": shared + own}, finder)
    names = [e["name"] for e in got["FRA"] if e["kind"] == "war"]
    assert set(names) == {"World war", "Own war", "Quake"}
    assert next(e for e in got["DEU"] if e["name"] == "World war")["end"] == "1905"


def test_bundled_files_cover_the_world():
    capitals = [c for c in all_countries() if any(row[4] for row in places(c)["cities"])]
    assert len(capitals) > 180
    assert places("ZZZ") == {"cities": [], "peaks": []} and companies("ZZZ") == [] and timeline("ZZZ") == []
    assert set(stored("companies")) | set(stored("timeline")) | set(stored("places")) <= set(all_countries())
    assert len(stored("companies")) > 100 and len(stored("timeline")) > 200
    assert "apple.com" in company_sites()
    assert all(e["start"][0].isdigit() and (e["end"] is None or e["end"] > e["start"]) for e in timeline("FRA"))
    assert domain_of("https://www.Example.com/a") == "example.com" and domain_of("nonsense") is None


def test_routes(client):
    assert client.get("/api/country/FRA/places").json()["cities"][0][2] == "Paris"
    assert client.get("/api/country/USA/companies").json()[0]["name"]
    assert client.get("/api/country/KEN/timeline").json()[0]["start"]
    assert client.get("/api/country/ZZZ/places").status_code == 404
