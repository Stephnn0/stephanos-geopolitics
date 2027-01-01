"""Photos of people: who is matched, what is kept, and what is asked for."""

import httpx
import pytest

from app import faces as module
from app.articles import people_now
from tests.test_outlets import PNG

PAGES = {
    "Ann Lee": {"wikibase_item": "Q1"}, "Old Name": {"wikibase_item": "Q2"},
    "John Smith": {"wikibase_item": "Q3", "disambiguation": ""}, "New York": {"wikibase_item": "Q4"},
}


@pytest.fixture
def wiki(online, seed):
    """Wikipedia, Wikidata and Commons as they answer for the names in PAGES."""
    asked = []

    def wikipedia(r):
        asked.append(("wikipedia", r.url.params["titles"]))
        pages = [{"title": t, "pageprops": p} for t, p in PAGES.items()]
        return httpx.Response(200, json={"query": {"pages": pages, "redirects": [{"from": "Annie Lee", "to": "Ann Lee"}]}})

    def wikidata(r):
        asked.append(("wikidata", r.content.decode()))
        row = lambda q, **more: {"p": {"value": f"http://www.wikidata.org/entity/{q}"}, "file": {"value": f"http://commons.wikimedia.org/wiki/Special:FilePath/{q}%20a.jpg"}, **more}  # noqa: E731
        return httpx.Response(200, json={"results": {"bindings": [row("Q1"), row("Q2", died={"value": "1850-01-01T00:00:00Z"})]}})

    def commons(r):
        asked.append(("commons", r.url.params["titles"]))
        info = {"thumburl": "https://thumb.wikimedia.org/a.png", "url": "https://upload.wikimedia.org/a.png", "descriptionurl": "https://commons.wikimedia.org/wiki/File:Q1_a.jpg",
                "extmetadata": {"Artist": {"value": '<a href="//x">Jo &amp; Co</a>'}, "LicenseShortName": {"value": "CC BY-SA 4.0"}}}
        return httpx.Response(200, json={"query": {"pages": [{"title": "File:Q1 a.jpg", "imageinfo": [info]}]}})

    online.replies |= {
        "en.wikipedia.org": wikipedia, "query.wikidata.org": wikidata, "commons.wikimedia.org": commons,
        "thumb.wikimedia.org": lambda r: asked.append(("picture", r.url.path)) or httpx.Response(200, content=PNG),
    }
    online.asked = asked
    return online


def name_in_news(seed, *names):
    seed.conn.executemany("INSERT INTO daily_person (day, iso3, name, n) VALUES ('2026-12-25', 'FRA', ?, 3)", [(n,) for n in names])
    seed.conn.commit()


def test_only_a_person_of_this_century_with_that_exact_title_gets_a_photo(wiki, seed):
    name_in_news(seed, "Annie Lee", "Old Name", "John Smith", "New York", "No Page")
    assert len(people_now(seed.conn, "FRA")) == 5
    got = wiki.get("/api/country/FRA/faces").json()
    assert got == {"Annie Lee": {"author": "Jo & Co", "license": "CC BY-SA 4.0", "page": "https://commons.wikimedia.org/wiki/File:Q1_a.jpg"}}
    picture = wiki.get("/api/face", params={"name": "Annie Lee"})
    assert picture.content == PNG and picture.headers["content-type"] == "image/png" and picture.headers["x-content-type-options"] == "nosniff"
    assert wiki.get("/api/face", params={"name": "Old Name"}).status_code == 404
    assert wiki.get("/api/face", params={"name": "Never Asked"}).status_code == 404
    photos = [a for a in wiki.asked if a[0] == "picture"]
    wiki.get("/api/country/FRA/faces")  # everything is known now, missing ones too
    assert [a for a in wiki.asked if a[0] == "picture"] == photos and [a[0] for a in wiki.asked].count("wikipedia") == 1


def test_a_failure_is_not_remembered(wiki, seed):
    name_in_news(seed, "Ann Lee")
    working = wiki.replies["commons.wikimedia.org"]
    wiki.replies["commons.wikimedia.org"] = httpx.Response(500)
    assert wiki.get("/api/country/FRA/faces").json() == {}
    wiki.replies["commons.wikimedia.org"] = working
    assert list(wiki.get("/api/country/FRA/faces").json()) == ["Ann Lee"]


def test_a_picture_from_elsewhere_is_refused(wiki, seed):
    import asyncio

    async def ask(url):
        async with httpx.AsyncClient(transport=httpx.MockTransport(lambda r: httpx.Response(200, content=PNG))) as client:
            return await module._body(client, url)

    assert asyncio.run(ask("https://upload.wikimedia.org/a.png")) == PNG
    assert asyncio.run(ask("https://wikimedia.org.evil.example/a.png")) is None
    assert asyncio.run(ask("http://upload.wikimedia.org/a.png")) is None


def test_people_of_a_year(wiki, seed):
    seed.conn.execute("INSERT INTO past_people VALUES ('FRA', '2022-03-02', 'Ann Lee', 4)")
    seed.conn.commit()
    assert list(wiki.get("/api/country/FRA/faces", params={"year": 2022}).json()) == ["Ann Lee"]
    assert wiki.get("/api/country/FRA/faces", params={"year": 2023}).json() == {}
    assert wiki.get("/api/country/FRA/faces", params={"year": 1999}).status_code == 422
