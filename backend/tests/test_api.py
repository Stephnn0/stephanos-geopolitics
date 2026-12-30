"""Map and country API, against a seeded temporary database."""

from datetime import UTC, datetime, timedelta

import httpx
import pytest
from fastapi.testclient import TestClient

from app.db import connect, save_file
from app.main import create_app
from tests.gdelt_rows import make_event

LATEST = datetime(2026, 12, 25, 12, 0, tzinfo=UTC)


class Seed:
    """Writes events into the app's database. Every 15-minute stamp is marked loaded."""

    def __init__(self, path):
        self.conn = connect(path)
        self.next_id = 1

    def coverage(self, hours: float, end: datetime = LATEST) -> None:
        for i in range(int(hours * 4)):
            save_file(self.conn, (end - timedelta(minutes=15 * i)).strftime("%Y%m%d%H%M%S"), [])

    def add(self, n: int = 1, ago: float = 0, **changes) -> None:
        """n events, `ago` hours before LATEST, each with its own id and url unless given."""
        at = LATEST - timedelta(hours=ago)
        events = []
        for _ in range(n):
            fields = {"id": self.next_id, "url": f"https://example.com/{self.next_id}", **changes}
            events.append(make_event(added_at=at, **fields))
            self.next_id += 1
        save_file(self.conn, at.strftime("%Y%m%d%H%M%S"), events)


@pytest.fixture
def seed(tmp_path):
    s = Seed(tmp_path / "geo.db")
    yield s
    s.conn.close()


@pytest.fixture
def client(tmp_path, seed):
    with TestClient(create_app(db_path=tmp_path / "geo.db", ingest=False)) as c:
        yield c


def test_status_reports_coverage(client, seed):
    seed.coverage(48)
    body = client.get("/api/status").json()
    assert body["coverage_hours"] == 48
    assert body["data_through"] == "2026-12-25T12:00:00Z"
    assert body["last_success"].endswith("Z")  # falls back to when the last file was loaded
    assert (body["files_loaded"], body["files_total"], body["last_error"]) == (0, 0, None)


def test_status_when_empty(client):
    body = client.get("/api/status").json()
    assert (body["coverage_hours"], body["data_through"], body["last_success"]) == (0, None, None)


def test_coverage_stops_at_a_long_gap_but_not_one_missing_file(client, seed):
    seed.coverage(10)
    seed.coverage(10, end=LATEST - timedelta(hours=10, minutes=15))  # one file missing
    seed.coverage(10, end=LATEST - timedelta(hours=50))  # app was off
    assert client.get("/api/status").json()["coverage_hours"] == 20.2


def countries(client, window="24h"):
    resp = client.get(f"/api/countries?window={window}")
    assert resp.status_code == 200
    return {c["iso3"]: c for c in resp.json()}


def test_every_country_is_listed_even_without_events(client):
    rows = countries(client)
    assert len(rows) > 200
    assert rows["FRA"] == {
        "iso3": "FRA", "iso2": "FR", "name": "France", "continent": "Europe",
        "score": None, "change": None, "events": 0, "conflicts": 0,
    }


def test_countries_score_and_change(client, seed):
    seed.coverage(48)
    seed.add(10, ago=1, quad_class=4, mentions=10)  # 100 / (100 + 50)
    seed.add(5, ago=30, quad_class=4, mentions=10)  # 50 / (100 + 50)
    seed.add(5, ago=30, quad_class=1, mentions=10)
    china = countries(client)["CHN"]
    assert (china["score"], china["change"], china["events"]) == (66.7, 33.4, 10)
    assert countries(client, "3d")["CHN"]["events"] == 20


def test_change_needs_twice_the_window_of_history(client, seed):
    seed.coverage(40)
    seed.add(10, ago=1)
    seed.add(10, ago=30)
    china = countries(client)["CHN"]
    assert china["score"] is not None and china["change"] is None


def test_windows_end_at_the_newest_data_not_at_the_clock(client, seed):
    seed.add(10, ago=23.75)
    seed.add(3, ago=24)  # exactly one window back belongs to the previous window
    seed.coverage(1)
    assert countries(client)["CHN"]["events"] == 10


@pytest.mark.parametrize("route", ["countries", "events", "country/CHN"])
def test_unknown_window_is_rejected(client, route):
    assert client.get(f"/api/{route}?window=2h").status_code == 422


def test_center_points_count_but_are_not_dots(client, seed):
    seed.add(1, precise=False)
    assert client.get("/api/events?window=24h").json() == []
    assert countries(client)["CHN"]["events"] == 1


def test_events_shape_order_and_limit(client, seed):
    seed.add(1, mentions=5)
    seed.add(1, mentions=50, category="protest")
    seed.add(1, mentions=20)
    seed.add(1, mentions=99, lat=None, lon=None)
    seed.add(1, ago=25, mentions=99)
    rows = client.get("/api/events?window=24h&limit=2").json()
    assert [r["mentions"] for r in rows] == [50, 20]
    assert rows[0] == {
        "id": 2, "added_at": "2026-12-25T12:00:00Z", "iso3": "CHN", "category": "protest",
        "actor1": "UNITED STATES", "actor2": "CHINA", "place": "Beijing, Beijing, China",
        "lat": 39.9289, "lon": 116.388, "mentions": 50, "url": "https://example.com/2",
        "involved": [
            {"iso3": "USA", "iso2": "US", "name": "United States"},
            {"iso3": "CHN", "iso2": "CN", "name": "China"},
        ],
    }


def test_events_by_category(client, seed):
    seed.add(1, category="protest")
    seed.add(1, category="violence")
    seed.add(1, category="military")

    def cats(q):
        return sorted(e["category"] for e in client.get(f"/api/events?window=24h{q}").json())

    assert cats("") == ["military", "protest", "violence"]
    assert cats("&categories=protest,military") == ["military", "protest"]
    assert cats("&categories=") == []  # nothing selected is not the same as no filter
    assert client.get("/api/events?window=24h&categories=nope").status_code == 422
    assert client.get("/api/events?window=24h&limit=2001").status_code == 422


def test_feed_is_newest_first_one_per_article(client, seed):
    seed.add(1, ago=2)
    seed.add(3, ago=1, url="https://example.com/same")
    seed.add(1, ago=0, category="protest", precise=False)
    rows = client.get("/api/feed").json()
    assert [r["url"][-4:] for r in rows] == ["om/5", "same", "om/1"]
    assert len(client.get("/api/feed?limit=1").json()) == 1
    assert [r["id"] for r in client.get("/api/feed?categories=protest").json()] == [5]
    assert client.get("/api/feed?categories=").json() == []


def country(client, iso3="CHN", query=""):
    resp = client.get(f"/api/country/{iso3}?window=24h{query}")
    assert resp.status_code == 200
    return resp.json()


def test_country_has_score_and_mix(client, seed):
    seed.add(9, category="violence", mentions=10, quad_class=4)
    seed.add(2, category="protest", mentions=10, quad_class=1, precise=False)
    seed.add(4, ago=30, category="military")
    body = country(client)
    assert (body["iso3"], body["name"], body["events"]) == ("CHN", "China", 11)
    assert body["score"] == countries(client)["CHN"]["score"]
    assert body["mix"] == {
        "cooperation": 0, "tension": 0, "protest": 2, "military": 0, "sanctions": 0, "violence": 9
    }


def test_unknown_country_is_404(client):
    assert client.get("/api/country/ZZZ?window=24h").status_code == 404


def test_top_events_one_per_article_most_mentioned_first(client, seed):
    seed.add(3, mentions=80, url="https://example.com/same")
    seed.add(20, mentions=10)
    seed.add(1, mentions=90, category="protest", precise=False)
    top = country(client)["top_events"]
    assert len(top) == 15
    assert [e["mentions"] for e in top[:3]] == [90, 80, 10]
    assert len({e["url"] for e in top}) == 15
    only = country(client, query="&categories=protest")
    assert len(only["top_events"]) == 1
    assert only["events"] == 24  # the filter never touches the score or its inputs


def test_pairs_count_both_directions(client, seed):
    # located anywhere: a pair is about who acted, not where
    seed.add(3, actor1_iso3="CHN", actor2_iso3="USA", goldstein=-8.0, iso3="FRA")
    seed.add(2, actor1_iso3="USA", actor2_iso3="CHN", goldstein=-3.0)
    seed.add(5, actor1_iso3="CHN", actor2_iso3="DEU", goldstein=4.0)
    seed.add(4, actor1_iso3="CHN", actor2_iso3="JPN", goldstein=-9.0)  # too few
    seed.add(9, actor1_iso3="CHN", actor2_iso3="CHN", goldstein=-9.0)  # not a pair
    seed.add(9, actor1_iso3="CHN", actor2_iso3=None, goldstein=-9.0)
    body = country(client)
    usa = {"iso3": "USA", "iso2": "US", "name": "United States", "continent": "North America",
           "events": 5, "avg_goldstein": -6.0}
    assert body["hostile"] == [usa]
    assert body["friendly"] == [
        {"iso3": "DEU", "iso2": "DE", "name": "Germany", "continent": "Europe",
         "events": 5, "avg_goldstein": 4.0}
    ]
    assert country(client, "USA")["hostile"][0]["iso3"] == "CHN"


def test_pairs_worst_first_at_most_five(client, seed):
    for i, other in enumerate(["USA", "DEU", "FRA", "JPN", "GBR", "RUS"]):
        seed.add(5, actor1_iso3="CHN", actor2_iso3=other, goldstein=-1.0 - i)
    hostile = country(client)["hostile"]
    assert [p["iso3"] for p in hostile] == ["RUS", "GBR", "JPN", "FRA", "DEU"]


@pytest.fixture
def online_client(tmp_path, seed):
    """Like `client`, but the DOC and World Bank APIs answer according to `replies`."""
    replies = {}

    def handler(request):
        return replies[request.url.host]

    app = create_app(
        db_path=tmp_path / "geo.db", ingest=False, transport=httpx.MockTransport(handler)
    )
    with TestClient(app) as c:
        c.replies = replies
        yield c


def test_headlines_route(online_client):
    article = {"title": "T", "url": "https://n.example", "domain": "n.example",
               "seendate": "20261225T113000Z"}
    online_client.replies["api.gdeltproject.org"] = httpx.Response(
        200, json={"articles": [article]}
    )
    body = online_client.get("/api/country/FRA/headlines").json()
    assert (body["status"], body["articles"][0]["seen_at"]) == ("ok", "2026-12-25T11:30:00Z")
    assert online_client.get("/api/country/ZZZ/headlines").status_code == 404


def test_facts_route(online_client):
    online_client.replies["api.worldbank.org"] = httpx.Response(500)
    assert online_client.get("/api/country/FRA/facts").status_code == 503
    rows = [{"countryiso3code": "FRA", "date": "2024", "value": 1.5}]
    online_client.replies["api.worldbank.org"] = httpx.Response(200, json=[{}, rows])
    assert len(online_client.get("/api/country/FRA/facts").json()) == 4
    assert online_client.get("/api/country/TWN/facts").json() == []
    assert online_client.get("/api/country/ZZZ/facts").status_code == 404


def test_countries_count_conflict_events(client, seed):
    seed.add(2, quad_class=4)
    seed.add(3, quad_class=3)
    seed.add(4, quad_class=1)
    seed.add(5, ago=30, quad_class=4)
    assert countries(client)["CHN"]["conflicts"] == 5


def test_events_name_the_countries_involved(client, seed):
    seed.add(1, actor1_iso3="USA", actor2_iso3="CUB", iso3="CUB")
    seed.add(1, ago=1, actor1_iso3=None, actor2_iso3="CHN", iso3="FRA")
    first, second = client.get("/api/feed").json()
    assert first["involved"] == [
        {"iso3": "USA", "iso2": "US", "name": "United States"},
        {"iso3": "CUB", "iso2": "CU", "name": "Cuba"},
    ]
    assert [c["iso3"] for c in second["involved"]] == ["CHN", "FRA"]  # who acted, then where
    assert country(client, "FRA")["top_events"][0]["involved"] == second["involved"]


def test_feed_counts_the_outlets_behind_each_story(client, seed):
    seed.add(1, ago=1, url="https://www.a.com/1")
    seed.add(1, ago=2, url="https://b.com/1")
    seed.add(1, ago=3, url="https://b.com/2", iso3="FRA")  # another place: another story
    assert [e["outlets"] for e in client.get("/api/feed").json()] == [2, 2, 1]


def test_top_events_count_their_outlets(client, seed):
    seed.add(1, mentions=50, url="https://a.com/1")
    seed.add(1, mentions=20, url="https://b.com/1")
    assert [e["outlets"] for e in country(client)["top_events"]] == [2, 2]


def test_unusual_says_how_many_days_it_still_needs(client, seed):
    seed.add(20, quad_class=4)
    body = client.get("/api/unusual").json()
    assert body == {"ready": False, "days": 0, "needed": 7, "countries": []}
