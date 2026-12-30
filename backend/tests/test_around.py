"""One story per country, for the news that travels around the globe."""

from app.around import best_story


def _named(seed, title, **event):
    seed.add(**event)
    seed.conn.execute("INSERT INTO articles VALUES (?, ?, ?, ?)", (event["url"], "2026-01-01T00:00:00Z", "a.com", title))
    seed.conn.commit()


def test_best_story_prefers_a_headline_that_names_the_country():
    peru = [{"title": "Local radio station", "mentions": 8, "url": "a"}, {"title": "Peru's grid fails", "mentions": 5, "url": "b"}]
    assert best_story("Peru", peru, set())["url"] == "b"
    assert best_story("Peru", [{**peru[0], "mentions": 50}, peru[1]], set())["url"] == "a"  # far bigger news still wins
    assert best_story("Peru", peru, {"b"})["url"] == "a"  # told already, for another country
    assert best_story("Peru", peru, {"a", "b"}) is None


def test_around_gives_each_country_one_recent_story_busiest_first(client, seed):
    seed.coverage(1)
    _named(seed, "Kenya votes | The Site", iso3="KEN", url="https://a.com/1", mentions=9)
    _named(seed, "Paris talks", iso3="FRA", url="https://a.com/2", mentions=4)
    _named(seed, "More from Paris", iso3="FRA", url="https://a.com/3", mentions=2)
    _named(seed, "Last week in Chad", iso3="TCD", url="https://a.com/4", mentions=99, ago=30)
    seed.add(iso3="PER", url="https://a.com/5", mentions=9)  # nothing to show without a headline
    found = client.get("/api/around").json()
    assert [(s["iso3"], s["iso2"], s["name"], s["title"]) for s in found] == [
        ("FRA", "FR", "France", "Paris talks"), ("KEN", "KE", "Kenya", "Kenya votes")]
    assert found[0]["url"] == "https://a.com/2" and found[0]["id"]


def test_around_is_empty_without_news(client):
    assert client.get("/api/around").json() == []
