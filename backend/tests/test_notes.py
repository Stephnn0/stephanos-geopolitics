"""What the person using the app writes: watchlist, signposts, forecasts and analyses."""

import sqlite3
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


# --- Forecast journal ----------------------------------------------------------------

DAY0 = datetime(2026, 1, 1, tzinfo=UTC)


def at(days: float) -> str:
    return (DAY0 + timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%SZ")


def test_brier_one_estimate():
    assert notes.brier([(at(0), 80)], 1, at(10)) == pytest.approx(0.04)
    assert notes.brier([(at(0), 80)], 0, at(10)) == pytest.approx(0.64)


def test_brier_weighs_each_estimate_by_the_time_it_stood():
    assert notes.brier([(at(0), 50), (at(5), 90)], 1, at(10)) == pytest.approx(0.13)
    assert notes.brier([(at(0), 50), (at(1), 90)], 1, at(10)) == pytest.approx(0.034)


def test_brier_when_answered_at_once():
    assert notes.brier([(at(0), 80)], 1, at(0)) == pytest.approx(0.04)


def ask(conn, chance=80, due="2026-01-11", when=DAY0):
    return notes.add_forecast(conn, "Will talks resume?", "FRA", due, chance, "They did twice before", when)


def test_a_new_forecast_keeps_its_first_estimate(seed):
    i = ask(seed.conn)
    [f] = notes.forecasts(seed.conn)
    assert (f["id"], f["question"], f["country"]["name"], f["due"], f["outcome"]) == (i, "Will talks resume?", "France", "2026-01-11", None)
    assert f["updates"] == [{"chance": 80, "reason": "They did twice before", "made_at": at(0)}]
    assert f["score"] is None


def test_updating_adds_to_the_history(seed):
    i = ask(seed.conn, chance=50)
    notes.update_forecast(seed.conn, i, 90, "Date announced", DAY0 + timedelta(days=5))
    assert [u["chance"] for u in notes.forecasts(seed.conn)[0]["updates"]] == [50, 90]


def test_no_updates_after_the_due_date_or_the_answer(seed):
    """Changing a chance once the answer is known would only flatter the score."""
    i = ask(seed.conn)
    with pytest.raises(notes.Closed):
        notes.update_forecast(seed.conn, i, 99, "It happened", DAY0 + timedelta(days=12))
    notes.update_forecast(seed.conn, i, 85, "Still the due date in Hawaii", DAY0 + timedelta(days=11, hours=11))
    notes.resolve_forecast(seed.conn, i, 1, DAY0 + timedelta(days=11, hours=11))
    with pytest.raises(notes.Closed):
        notes.update_forecast(seed.conn, i, 99, "x", DAY0 + timedelta(days=11, hours=11))
    with pytest.raises(LookupError):
        notes.update_forecast(seed.conn, 99, 50, "x", DAY0)


def test_resolving_scores_it_once(seed):
    i = ask(seed.conn, chance=50)
    notes.update_forecast(seed.conn, i, 90, "Date announced", DAY0 + timedelta(days=5))
    notes.resolve_forecast(seed.conn, i, 1, DAY0 + timedelta(days=10))
    assert notes.forecasts(seed.conn)[0]["score"] == 0.13
    with pytest.raises(notes.Closed):
        notes.resolve_forecast(seed.conn, i, 0, DAY0 + timedelta(days=10))
    with pytest.raises(LookupError):
        notes.resolve_forecast(seed.conn, 99, 0, DAY0)


def test_answering_late_does_not_change_the_score(seed):
    scores = []
    for late in (0, 300):
        i = ask(seed.conn, chance=50, due="2026-01-10")
        notes.update_forecast(seed.conn, i, 90, "x", DAY0 + timedelta(days=5.25))
        notes.resolve_forecast(seed.conn, i, 1, DAY0 + timedelta(days=10.5 + late))
        scores.append(notes.forecasts(seed.conn)[0]["score"])
    assert scores == [0.13, 0.13]


def test_only_open_forecasts_can_be_deleted(seed):
    """Deleting the misses would make anyone look like a good forecaster."""
    i, j = ask(seed.conn), ask(seed.conn)
    notes.delete_forecast(seed.conn, i)
    notes.resolve_forecast(seed.conn, j, 0, DAY0 + timedelta(days=1))
    with pytest.raises(notes.Closed):
        notes.delete_forecast(seed.conn, j)
    assert [f["id"] for f in notes.forecasts(seed.conn)] == [j]
    assert seed.conn.execute("SELECT COUNT(*) FROM forecast_updates").fetchone()[0] == 1


def test_calibration_waits_for_ten_answers(seed):
    for k in range(10):
        assert notes.calibration(seed.conn)["bands"] is None
        i = ask(seed.conn, chance=90 if k < 5 else 10)
        notes.resolve_forecast(seed.conn, i, int(k < 4), DAY0 + timedelta(days=1))
    result = notes.calibration(seed.conn)
    assert (result["resolved"], result["needed"], result["score"]) == (10, 10, 0.09)
    assert result["bands"] == [
        {"from": 1, "to": 20, "count": 5, "average_chance": 10, "happened": 0},
        {"from": 81, "to": 99, "count": 5, "average_chance": 90, "happened": 80},
    ]


def new_forecast(**changes):
    due = (datetime.now(UTC) + timedelta(days=5)).date().isoformat()
    return {"question": "Will talks resume?", "iso3": None, "due": due, "chance": 80, "reason": "", **changes}


def test_journal_routes(client):
    reply = client.post("/api/journal", json=new_forecast())
    assert reply.status_code == 201
    i = reply.json()["forecasts"][0]["id"]
    updated = client.post(f"/api/journal/{i}/updates", json={"chance": 60, "reason": "Delay"}).json()
    assert [u["chance"] for u in updated["forecasts"][0]["updates"]] == [80, 60]
    resolved = client.post(f"/api/journal/{i}/resolve", json={"happened": True}).json()
    assert resolved["forecasts"][0]["outcome"] == 1 and resolved["calibration"]["resolved"] == 1
    assert client.post(f"/api/journal/{i}/updates", json={"chance": 60, "reason": ""}).status_code == 409
    assert client.post(f"/api/journal/{i}/resolve", json={"happened": False}).status_code == 409
    assert client.delete(f"/api/journal/{i}").status_code == 409
    assert client.delete("/api/journal/99").status_code == 404
    assert client.get("/api/journal").json() == resolved


@pytest.mark.parametrize("changes, status", [
    ({"chance": 0}, 422), ({"chance": 100}, 422), ({"question": "  "}, 422), ({"due": "2020-01-01"}, 422),
    ({"due": "soon"}, 422), ({"iso3": "ZZZ"}, 404), ({"iso3": "FRA"}, 201),
])
def test_forecasts_that_make_no_sense_are_refused(client, changes, status):
    assert client.post("/api/journal", json=new_forecast(**changes)).status_code == status


# --- Analyses ------------------------------------------------------------------------

BODY = {
    "hypotheses": ["It is a bluff", "It is preparation"],
    "evidence": [{"text": "Field hospitals moved", "url": "", "credibility": 3, "marks": ["II", "C"]}],
    "assumptions": [{"text": "The photos are recent", "confidence": "caveated"}],
}


def test_two_tabs_saving_the_same_analysis(seed):
    """The second tab still shows version 1, so its save would wipe the first tab's work."""
    i = notes.save_analysis(seed.conn, None, "Border build-up", BODY, 0, NOW)
    notes.save_analysis(seed.conn, i, "First tab", BODY, 1, NOW)
    with pytest.raises(notes.Outdated):
        notes.save_analysis(seed.conn, i, "Second tab", BODY, 1, NOW)
    [a] = notes.analyses(seed.conn)
    assert (a["title"], a["version"], a["body"]) == ("First tab", 2, BODY)
    with pytest.raises(LookupError):
        notes.save_analysis(seed.conn, 99, "Deleted meanwhile", BODY, 1, NOW)


def test_analysis_routes(client):
    made = client.post("/api/analyses", json={"title": "Build-up", **BODY})
    assert made.status_code == 201
    a = made.json()
    assert (a["title"], a["version"], a["evidence"]) == ("Build-up", 1, BODY["evidence"])
    saved = client.put(f"/api/analyses/{a['id']}", json={**BODY, "title": "New", "version": 1})
    assert saved.json()["version"] == 2
    assert client.put(f"/api/analyses/{a['id']}", json={**BODY, "title": "Old", "version": 1}).status_code == 409
    assert [x["title"] for x in client.get("/api/analyses").json()] == ["New"]
    assert client.delete(f"/api/analyses/{a['id']}").json() == []
    assert client.put(f"/api/analyses/{a['id']}", json={**BODY, "title": "x", "version": 2}).status_code == 404


@pytest.mark.parametrize("change", [
    {"hypotheses": ["Only one"]},  # marks no longer match either
    {"evidence": [{**BODY["evidence"][0], "marks": ["C"]}]},
    {"evidence": [{**BODY["evidence"][0], "marks": ["C", "maybe"]}]},
    {"evidence": [{**BODY["evidence"][0], "credibility": 4}]},
    {"title": ""},
])
def test_malformed_analyses_are_refused(client, change):
    assert client.post("/api/analyses", json={"title": "T", **BODY, **change}).status_code == 422


def test_estimates_made_after_the_event_do_not_count(seed):
    """20% was wrong. Moving to 99% once it had happened must not repair the score."""
    i = ask(seed.conn, chance=20, due="2026-01-31")
    notes.update_forecast(seed.conn, i, 99, "It happened yesterday", DAY0 + timedelta(days=3))
    notes.resolve_forecast(seed.conn, i, 1, DAY0 + timedelta(days=40), known_at=DAY0 + timedelta(days=2))
    [f] = notes.forecasts(seed.conn)
    assert (f["score"], f["final"]) == (0.64, 20)
    assert len(f["updates"]) == 2  # still shown


def test_the_first_estimate_always_counts(seed):
    i = ask(seed.conn, chance=20)
    notes.resolve_forecast(seed.conn, i, 1, DAY0 + timedelta(days=1), known_at=DAY0 - timedelta(hours=9))
    assert notes.forecasts(seed.conn)[0]["score"] == 0.64


def test_calibration_uses_the_estimate_that_counted(seed):
    for _ in range(10):
        i = ask(seed.conn, chance=20)
        notes.update_forecast(seed.conn, i, 99, "", DAY0 + timedelta(days=3))
        notes.resolve_forecast(seed.conn, i, 1, DAY0 + timedelta(days=4), known_at=DAY0 + timedelta(days=2))
    assert [b["average_chance"] for b in notes.calibration(seed.conn)["bands"]] == [20]


def test_resolve_route_takes_when_it_was_known(client):
    i = client.post("/api/journal", json=new_forecast()).json()["forecasts"][0]["id"]
    url = f"/api/journal/{i}/resolve"
    later = (datetime.now(UTC) + timedelta(days=2)).isoformat()
    assert client.post(url, json={"happened": True, "known_at": later}).status_code == 422
    assert client.post(url, json={"happened": True, "known_at": "2026-01-01T00:00:00"}).status_code == 422  # no zone
    past = (datetime.now(UTC) - timedelta(hours=1)).isoformat()
    assert client.post(url, json={"happened": True, "known_at": past}).json()["forecasts"][0]["outcome"] == 1


def test_a_deleted_id_is_never_used_again(seed):
    """An old tab still showing the deleted analysis would overwrite the new one."""
    old = notes.save_analysis(seed.conn, None, "Old", BODY, 0, NOW)
    notes.remove(seed.conn, "analyses", old)
    assert notes.save_analysis(seed.conn, None, "New", BODY, 0, NOW + timedelta(seconds=1)) != old
    a, b = (notes.save_analysis(seed.conn, None, "Same moment", BODY, 0, NOW) for _ in range(2))
    assert a != b


def test_a_database_from_before_these_columns_is_upgraded(tmp_path):
    from app.db import connect
    path = tmp_path / "old.db"
    with sqlite3.connect(path) as old:
        old.execute("CREATE TABLE files (stamp TEXT PRIMARY KEY, loaded_at TEXT NOT NULL)")
        old.execute("INSERT INTO files VALUES ('20261225120000', 'x')")
        old.execute("""CREATE TABLE forecasts (id INTEGER PRIMARY KEY, question TEXT NOT NULL, iso3 TEXT,
                       due TEXT NOT NULL, created_at TEXT NOT NULL, outcome INTEGER, resolved_at TEXT)""")
    old.close()
    conn = connect(path)
    i = ask(conn)
    notes.resolve_forecast(conn, i, 1, DAY0 + timedelta(days=1))
    assert notes.forecasts(conn)[0]["score"] == 0.04
    assert conn.execute("SELECT missing FROM files").fetchone()[0] == 0
    conn.close()


def test_a_very_long_link_can_be_saved(client):
    evidence = [{**BODY["evidence"][0], "url": "https://x.com/" + "a" * 5000}]
    assert client.post("/api/analyses", json={**BODY, "title": "T", "evidence": evidence}).status_code == 201
