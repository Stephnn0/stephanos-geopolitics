"""Names and logos of news websites, and the Sources panel's answers."""

import asyncio
import json

import httpx

from app.daily import roll_up
from app.outlets import logo_type, name_outlets, outlet_names

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 50


def found(*rows) -> bytes:
    return json.dumps({"results": {"bindings": [
        {"site": {"value": s}, "itemLabel": {"value": n}, "links": {"value": str(k)}} for s, n, k in rows
    ]}}).encode()


def name(conn, reply) -> list:
    asked = []

    def handler(request):
        asked.append(request.content.decode())
        return reply

    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            await name_outlets(conn, client)

    asyncio.run(go())
    return asked


def names(conn) -> dict:
    return {r["domain"]: r["name"] for r in conn.execute("SELECT * FROM outlet_names")}


def test_the_best_known_match_names_a_site_and_nothing_is_asked_twice(seed):
    seed.add(url="https://www.bbc.com/1")
    seed.add(url="https://nobody.example/1")
    roll_up(seed.conn)
    reply = httpx.Response(200, content=found(("https://www.bbc.com/", "BBC Weather", 3), ("http://bbc.com", "BBC", 90), ("https://nobody.example/", "Q123", 1)))
    assert len(name(seed.conn, reply)) == 1
    assert names(seed.conn) == {"bbc.com": "BBC", "nobody.example": None}
    assert name(seed.conn, reply) == []


def test_a_failed_lookup_is_tried_again(seed):
    seed.add(url="https://a.com/1")
    roll_up(seed.conn)
    name(seed.conn, httpx.Response(500))
    assert names(seed.conn) == {}


def test_an_address_that_could_break_the_query_is_never_sent(seed):
    seed.add(url="https://a.com>} DROP {/1")
    roll_up(seed.conn)
    assert name(seed.conn, httpx.Response(200, content=found())) == []


def test_only_real_pictures_are_accepted():
    assert logo_type(PNG) == "image/png"
    assert logo_type(b"\x00\x00\x01\x00" + b"0" * 9) == "image/x-icon"
    assert logo_type(b"<svg onload='x'>") is None and logo_type(b"<html>") is None and logo_type(b"") is None


def test_logo_is_fetched_once_and_only_for_known_sites(online, seed):
    seed.add(url="https://a.com/1")
    roll_up(seed.conn)
    asked = []
    online.replies["icons.duckduckgo.com"] = lambda r: asked.append(r.url.path) or httpx.Response(200, content=PNG)
    for _ in range(2):
        got = online.get("/api/logo/a.com")
        assert got.content == PNG and got.headers["content-type"] == "image/png"
        assert got.headers["x-content-type-options"] == "nosniff"
    assert asked == ["/ip3/a.com.ico"]
    assert online.get("/api/logo/stranger.com").status_code == 404
    assert online.get("/api/logo/worldbank.org").status_code == 200  # a data source
    assert len(asked) == 2


def test_no_logo_is_remembered_but_a_failure_is_not(online, seed):
    seed.add(url="https://a.com/1")
    roll_up(seed.conn)
    asked = []
    online.replies["icons.duckduckgo.com"] = lambda r: asked.append(1) or httpx.Response(503)
    assert online.get("/api/logo/a.com").status_code == 204
    online.replies["icons.duckduckgo.com"] = lambda r: asked.append(1) or httpx.Response(404, content=PNG)
    assert online.get("/api/logo/a.com").status_code == 204
    assert online.get("/api/logo/a.com").status_code == 204
    assert len(asked) == 3  # the failure, then the site with and without www


def test_a_logo_kept_under_www_is_found(online):
    online.replies["icons.duckduckgo.com"] = lambda r: httpx.Response(200 if "www." in r.url.path else 404, content=PNG)
    assert online.get("/api/logo/cia.gov").content == PNG


def test_sources_route(client, seed):
    seed.add(url="https://a.com/1")
    roll_up(seed.conn)
    seed.conn.execute("INSERT INTO outlet_names VALUES ('a.com', 'The A', '2026-12-25T00:00:00Z')")
    seed.conn.execute("INSERT INTO articles VALUES ('https://a.com/1', '2026-12-25T12:00:00Z', 'a.com', 'One')")
    seed.conn.execute("INSERT INTO bylines VALUES ('https://a.com/1', 'Ann Lee')")
    seed.conn.execute("INSERT INTO daily_reporter VALUES ('2026-12-25', 'Ann Lee', 'a.com', 1)")
    seed.conn.commit()
    got = client.get("/api/sources", params={"days": 7}).json()
    assert got["outlets"] == [{"domain": "a.com", "name": "The A", "stories": 1, "reporters": 1}]
    assert got["reporters"] == [{"name": "Ann Lee", "stories": 1, "outlets": [{"domain": "a.com", "name": "The A"}]}]
    assert (got["stories"], got["outlet_count"], got["reporter_count"], got["named"]) == (1, 1, 1, 1.0)
    assert got["reporters_since"] == "2026-12-25"
    assert {"GDELT Project", "World Bank"} <= {d["name"] for d in got["data"]}
    assert client.get("/api/sources", params={"days": 5}).status_code == 422
    assert client.get("/api/stories", params={"reporter": "Ann Lee"}).json()[0]["title"] == "One"
    assert client.get("/api/stories").status_code == 422


def test_sources_before_anything_is_stored(client):
    got = client.get("/api/sources").json()
    assert got["outlets"] == got["reporters"] == [] and got["named"] is None and got["reporters_since"] is None


def test_agencies_wikidata_misses_still_have_a_name(seed):
    assert outlet_names(seed.conn, {"aa.com.tr", "x.com"}) == {"aa.com.tr": "Anadolu Agency", "x.com": "x.com"}
