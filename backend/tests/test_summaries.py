"""Descriptions of stories, read from their own pages."""

import asyncio
import socket

import httpx
import pytest

from app import summaries as module
from app.summaries import LONGEST, is_public, parse_summary, prune_summaries, shorten

TEXT = "Ministers from both countries met in Paris on Tuesday to end the dispute."


def page(text=TEXT, title="Ministers meet") -> httpx.Response:
    return httpx.Response(200, html=f'<html><head><meta property="og:title" content="{title}"><meta property="og:description" content="{text}"></head></html>')


@pytest.fixture(autouse=True)
def no_lookups(monkeypatch):
    async def public(host):
        return host != "router.home"

    monkeypatch.setattr(module, "is_public", public)


def test_reads_the_description_and_headline_a_page_gives():
    assert parse_summary(f'<title>T &amp; U</title><meta name="Description" content="  {TEXT}\n ">') == ("T & U", TEXT)
    assert parse_summary(f'<meta content="&lt;b&gt;{TEXT}&lt;/b&gt;" property="og:description">')[1] == TEXT
    assert parse_summary("<p>nothing") == (None, None)


def test_a_slogan_or_a_repeat_of_the_headline_is_no_description():
    assert parse_summary('<meta name="description" content="All the news">')[1] is None
    assert parse_summary(f'<meta property="og:title" content="{TEXT}"><meta property="og:description" content="{TEXT}">')[1] is None


def test_long_text_ends_at_a_sentence_or_a_word():
    assert shorten(f"{TEXT} " * 9) == " ".join([TEXT] * 4)
    cut = shorten("word " * 200)
    assert len(cut) <= LONGEST and cut.endswith("word…")


def test_a_description_cut_off_by_its_site_is_ended_properly():
    def text(t):
        return parse_summary(f'<meta name="description" content="{t}"><title>Talks | A Radio</title>')

    assert text(f"{TEXT} They also agr") == ("Talks", TEXT)
    assert text("Ministers from both countries met in Paris on Tue")[1] == "Ministers from both countries met in Paris on…"


@pytest.mark.parametrize(("address", "public"), [("127.0.0.1", False), ("192.168.1.1", False), ("::1", False), ("93.184.216.34", True)])
def test_addresses_at_home_are_not_public(monkeypatch, address, public):
    async def go():
        async def found(*args, **kwargs):
            return [(socket.AF_INET, socket.SOCK_STREAM, 0, "", (address, 0))]

        monkeypatch.setattr(asyncio.get_running_loop(), "getaddrinfo", found)
        return await is_public("news.example")

    assert asyncio.run(go()) is public


def ask(client, *ids):
    resp = client.get("/api/summaries", params={"ids": ",".join(map(str, ids))})
    assert resp.status_code == 200
    return resp.json()


def test_descriptions_are_fetched_once_and_kept(online, seed):
    seed.add(url="https://a.com/1")
    asked = []
    online.replies["a.com"] = lambda r: asked.append(1) or page()
    for _ in range(2):
        assert ask(online, 1) == {"1": {"title": "Ministers meet", "text": TEXT}}
    assert len(asked) == 1


def test_a_site_that_refuses_is_left_alone_for_a_day(online, seed):
    seed.add(url="https://a.com/1")
    asked = []
    online.replies["a.com"] = lambda r: asked.append(1) or httpx.Response(403)
    for _ in range(2):
        assert ask(online, 1) == {"1": {"title": None, "text": None}}
    assert len(asked) == 1
    with seed.conn:
        seed.conn.execute("UPDATE summaries SET fetched_at = '2020-01-01T00:00:00Z'")
    ask(online, 1)
    assert len(asked) == 2


def test_when_offline_it_asks_again_next_time(online, seed):
    seed.add(url="https://a.com/1")

    def down(request):
        raise httpx.ConnectError("offline")

    online.replies["a.com"] = down
    ask(online, 1)
    online.replies["a.com"] = page()
    assert ask(online, 1)["1"]["text"] == TEXT


def test_redirects_are_followed_but_never_into_the_home_network(online, seed):
    seed.add(url="https://a.com/1")
    seed.add(url="https://b.com/1")
    seed.add(url="ftp://c.com/1")
    asked = []
    online.replies |= {
        "a.com": httpx.Response(301, headers={"location": "https://www.a.com/1"}), "www.a.com": page(),
        "b.com": httpx.Response(302, headers={"location": "http://router.home/reboot"}),
        "router.home": lambda r: asked.append(1) or page(),
    }
    got = ask(online, 1, 2, 3)
    assert [got[i]["text"] for i in "123"] == [TEXT, None, None]
    assert asked == []


def test_only_events_in_the_app_are_looked_up(online, seed):
    assert ask(online, 99) == {}
    assert online.get("/api/summaries", params={"ids": "https://a.com"}).status_code == 422


def test_descriptions_go_with_their_events(tmp_path, seed):
    seed.add(url="https://a.com/1")
    with seed.conn:
        for url in ("https://a.com/1", "https://gone.com/1"):
            seed.conn.execute("INSERT INTO summaries VALUES (?, 't', 'b', '2026-12-25T12:00:00Z')", (url,))
    prune_summaries(seed.conn)
    assert [r[0] for r in seed.conn.execute("SELECT url FROM summaries")] == ["https://a.com/1"]
