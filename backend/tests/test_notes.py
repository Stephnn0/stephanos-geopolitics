"""What the person using the app writes: watchlist, signposts, forecasts and analyses."""

from datetime import UTC, datetime, timedelta

import pytest

from app import notes
from app.db import prune
from tests.conftest import LATEST

NOW = datetime(2026, 12, 25, 12, 5, tzinfo=UTC)


def test_watching_twice_keeps_one_entry_and_order(seed):
    for iso3 in ("FRA", "CHN", "FRA"):
        notes.watch(seed.conn, iso3, NOW)
    assert notes.watched(seed.conn) == ["FRA", "CHN"]
    notes.unwatch(seed.conn, "FRA")
    assert notes.watched(seed.conn) == ["CHN"]


def rule(conn, iso3="CHN", metric="conflicts", threshold=5):
    return notes.add_signpost(conn, iso3, metric, threshold, NOW)["id"]


def test_a_signpost_fires_once_then_waits_until_the_value_has_dropped(seed):
    i = rule(seed.conn)
    seed.add(4, ago=30, quad_class=4)  # outside the 24 hours
    seed.add(4, quad_class=4)
    assert notes.check_signposts(seed.conn, NOW) == []
    seed.add(1, quad_class=4)
    assert notes.check_signposts(seed.conn, NOW) == [i]
    assert notes.check_signposts(seed.conn, NOW) == []  # still above: say it once
    seed.conn.execute("UPDATE totals SET conflicts = 0")
    assert notes.check_signposts(seed.conn, NOW) == []
    seed.conn.execute("UPDATE totals SET conflicts = 9")
    assert notes.check_signposts(seed.conn, NOW) == [i]


def test_no_score_neither_fires_nor_rearms(seed):
    i = rule(seed.conn, metric="score", threshold=50)
    seed.add(9, quad_class=4, mentions=100)  # one short of a score
    assert notes.check_signposts(seed.conn, NOW) == []
    seed.add(1, quad_class=4, mentions=100)
    assert notes.check_signposts(seed.conn, NOW) == [i]
    seed.conn.execute("UPDATE totals SET n = 5")
    notes.check_signposts(seed.conn, NOW)
    seed.conn.execute("UPDATE totals SET n = 10")
    assert notes.check_signposts(seed.conn, NOW) == []


def test_unusual_waits_until_it_knows_what_is_normal(seed):
    rule(seed.conn, metric="unusual", threshold=None)
    seed.add(50, quad_class=4)
    assert notes.check_signposts(seed.conn, NOW) == []


def test_a_country_without_news_counts_as_zero_conflicts(seed):
    i = rule(seed.conn, iso3="FRA", threshold=1)
    seed.add(1, iso3="FRA", quad_class=4)
    assert notes.check_signposts(seed.conn, NOW) == [i]
    seed.conn.execute("DELETE FROM totals")
    notes.check_signposts(seed.conn, NOW)
    seed.conn.execute("INSERT INTO totals SELECT ?, 'FRA', 1, 1, 0, 1, 1", (LATEST.strftime("%Y-%m-%dT%H:%M:%SZ"),))
    assert notes.check_signposts(seed.conn, NOW) == [i]


def test_pruning_news_never_touches_what_was_written(seed):
    rule(seed.conn)
    notes.watch(seed.conn, "CHN", NOW)
    prune(seed.conn, NOW + timedelta(days=900))
    assert notes.watched(seed.conn) == ["CHN"] and len(notes.signposts(seed.conn)) == 1


def test_seen_signposts_are_no_longer_new(seed):
    rule(seed.conn, threshold=1)
    seed.add(1, quad_class=4)
    notes.check_signposts(seed.conn, NOW)
    assert notes.signposts(seed.conn)[0]["new"]
    notes.mark_seen(seed.conn, NOW)
    assert [(s["new"], s["met_at"]) for s in notes.signposts(seed.conn)] == [(False, "2026-12-25T12:05:00Z")]


def test_removing_a_signpost(seed):
    i = rule(seed.conn)
    assert notes.remove(seed.conn, "signposts", i)
    assert not notes.remove(seed.conn, "signposts", i)
    assert notes.signposts(seed.conn) == []


# --- API ---------------------------------------------------------------------------


def test_watch_routes(client):
    assert client.put("/api/watch/FRA").json() == ["FRA"]
    assert client.put("/api/watch/ZZZ").status_code == 404
    assert client.get("/api/watch").json() == ["FRA"]
    assert client.delete("/api/watch/FRA").json() == []


def test_signpost_routes(client, seed):
    seed.add(3, quad_class=4)
    made = client.post("/api/signposts", json={"iso3": "CHN", "metric": "conflicts", "threshold": 2})
    assert made.status_code == 201
    first = client.get("/api/signposts").json()[0]
    assert (first["name"], first["new"], first["above"]) == ("China", True, True)  # checked at once
    assert client.post("/api/signposts/seen").json()[0]["new"] is False
    assert client.delete(f"/api/signposts/{first['id']}").json() == []
    assert client.delete(f"/api/signposts/{first['id']}").status_code == 404


@pytest.mark.parametrize("rule, status", [
    ({"iso3": "ZZZ", "metric": "conflicts", "threshold": 2}, 404),
    ({"iso3": "CHN", "metric": "conflicts"}, 422),
    ({"iso3": "CHN", "metric": "conflicts", "threshold": 0}, 422),
    ({"iso3": "CHN", "metric": "score", "threshold": 101}, 422),
    ({"iso3": "CHN", "metric": "unusual", "threshold": 5}, 422),
    ({"iso3": "CHN", "metric": "luck", "threshold": 5}, 422),
    ({"iso3": "CHN", "metric": "unusual"}, 201),
])
def test_signposts_that_make_no_sense_are_refused(client, rule, status):
    assert client.post("/api/signposts", json=rule).status_code == status
