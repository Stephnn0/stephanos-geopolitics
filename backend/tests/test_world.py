"""The world API: relations, forecasts, sanctions, profiles, risk and chokepoints."""

from app.daily import roll_up


def test_pair_is_the_same_in_either_order(client, seed):
    seed.add(3, actor1_iso3="USA", actor2_iso3="CHN")
    seed.add(1, actor1_iso3="CHN", actor2_iso3="USA")
    roll_up(seed.conn)
    one, two = client.get("/api/pair/USA/CHN").json(), client.get("/api/pair/CHN/USA").json()
    assert one["days"] == two["days"] and one["days"][0]["conflicts"] == 4
    assert one["days"][0]["full"] is False  # one file of 96
    assert (one["a"]["name"], one["b"]["name"]) == ("United States", "China")
    assert one["votes"]["gap"] == two["votes"]["gap"] > 3
    assert len(one["events"]) == 4 and one["events"][0]["outlets"] == 1


def test_pair_needs_two_different_known_countries(client):
    assert client.get("/api/pair/USA/USA").status_code == 422
    assert client.get("/api/pair/USA/ZZZ").status_code == 404


def test_pair_without_a_un_seat_has_no_votes(client):
    assert client.get("/api/pair/USA/XKX").json()["votes"] is None


def test_traits_give_the_globe_its_filters(client):
    body = client.get("/api/traits").json()
    assert body["countries"]["USA"] == {"system": "presidential", "structure": "federal"} and body["as_of"]
