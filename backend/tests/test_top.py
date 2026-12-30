"""The biggest stories, and checking for new ones on request."""

import httpx

from app.top import words


def test_top_news_are_three_different_stories_of_the_last_day(client, seed):
    seed.coverage(1)
    seed.add(url="https://a.com/cuba-airstrike-protest", mentions=90)
    seed.add(url="https://b.com/protest-over-cuba", mentions=80)
    seed.add(url="https://c.com/kyiv-prisoners", mentions=70)
    seed.add(url="https://d.com/earthquake", mentions=60)
    seed.add(url="https://e.com/old-story", mentions=99, ago=30)
    top = client.get("/api/top").json()
    assert [e["mentions"] for e in top] == [90, 70, 60]
    assert top[0]["outlets"] >= 1


def test_top_news_repeats_a_subject_rather_than_show_fewer(client, seed):
    seed.coverage(1)
    seed.add(url="https://a.com/cuba-one", mentions=9)
    seed.add(url="https://b.com/cuba-two", mentions=8)
    assert [e["mentions"] for e in client.get("/api/top").json()] == [9, 8]


def test_top_news_is_empty_without_events(client):
    assert client.get("/api/top").json() == []


def test_words_leave_out_what_every_address_has():
    assert words("https://a.com/news/2026/article/Kyiv-strike.html", "What Kyiv says") == {"kyiv", "strike"}


def test_refresh_checks_now_and_says_how_it_went(online):
    asked = []

    def gdelt(request):
        asked.append(request.url.path)
        return httpx.Response(503)

    online.replies["data.gdeltproject.org"] = gdelt
    assert online.post("/api/refresh").json()["offline"] is True
    assert asked == ["/gdeltv2/lastupdate.txt"]
    online.replies["data.gdeltproject.org"] = lambda r: (
        httpx.Response(200, text="1 x http://data.gdeltproject.org/gdeltv2/20261225120000.export.CSV.zip")
        if r.url.path.endswith(".txt") else httpx.Response(404))
    body = online.post("/api/refresh").json()
    assert body["offline"] is False and body["last_success"]


def test_refresh_leaves_a_check_under_way_alone(online):
    asked = []
    online.replies["data.gdeltproject.org"] = lambda r: asked.append(1) or httpx.Response(503)

    class Busy:
        def locked(self):
            return True

    online.app.state.status.busy = Busy()
    assert online.post("/api/refresh").status_code == 200
    assert asked == []
