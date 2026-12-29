import asyncio
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from app.db import connect
from app.headlines import HeadlineClient, parse_articles


def article(title="Talks resume", url="https://news.example/a", seen="20261225T113000Z"):
    return {"title": title, "url": url, "domain": "news.example", "seendate": seen}


# --- parse_articles

def test_parse_articles():
    assert parse_articles({"articles": [article()]}) == [{
        "title": "Talks resume", "url": "https://news.example/a",
        "domain": "news.example", "seen_at": "2026-12-25T11:30:00Z",
    }]


def test_parse_drops_duplicate_titles_ignoring_case():
    body = {"articles": [article("Talks resume"), article(" TALKS Resume ", "https://b.example")]}
    assert [a["url"] for a in parse_articles(body)] == ["https://news.example/a"]


def test_parse_skips_broken_entries_and_accepts_no_results():
    body = {"articles": [{"title": "no url"}, article(seen="nonsense"), "junk", article("Good")]}
    assert [a["title"] for a in parse_articles(body)] == ["Good"]
    assert parse_articles({}) == []


# --- HeadlineClient

class Clock:
    """Fake time: sleeping moves it forward."""

    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t

    def now(self):
        return datetime(2026, 12, 25, 12, tzinfo=UTC) + timedelta(seconds=self.t - 1000)

    async def sleep(self, seconds):
        self.t += seconds


class FakeDoc:
    def __init__(self, clock):
        self.clock, self.calls, self.queries = clock, [], []
        self.reply = lambda: httpx.Response(200, json={"articles": [article()]})

    def __call__(self, request):
        self.calls.append(self.clock.t)
        self.queries.append(request.url.params)
        return self.reply()


@pytest.fixture
def clock():
    return Clock()


@pytest.fixture
def doc(clock):
    return FakeDoc(clock)


@pytest.fixture
def headlines(tmp_path, clock, doc):
    path = tmp_path / "geo.db"
    connect(path).close()
    http = httpx.AsyncClient(transport=httpx.MockTransport(doc))
    return HeadlineClient(http, path, clock=clock, now=clock.now, sleep=clock.sleep)


def get(headlines, *codes):
    async def go():
        return await asyncio.gather(*(headlines.get(c) for c in codes))

    return asyncio.run(go())


UNAVAILABLE = {"status": "unavailable", "fetched_at": None, "articles": []}


def test_query_and_result(headlines, doc):
    [result] = get(headlines, "FRA")
    assert result["status"] == "ok"
    assert result["fetched_at"] == "2026-12-25T12:00:00Z"
    assert result["articles"][0]["title"] == "Talks resume"
    q = doc.queries[0]
    assert q["query"] == (
        '"France" (government OR military OR sanctions OR diplomacy OR conflict) '
        "sourcelang:english"
    )
    assert (q["mode"], q["format"], q["maxrecords"], q["timespan"], q["sort"]) == (
        "artlist", "json", "25", "3d", "hybridrel"
    )


def test_calls_are_at_least_six_seconds_apart(headlines, doc):
    get(headlines, "FRA", "DEU", "CHN")
    gaps = [b - a for a, b in zip(doc.calls, doc.calls[1:], strict=False)]
    assert len(gaps) == 2 and min(gaps) >= 6


def test_same_country_is_cached_for_30_minutes(headlines, doc, clock):
    get(headlines, "FRA", "FRA")
    clock.t += 29 * 60
    get(headlines, "FRA")
    assert len(doc.calls) == 1
    clock.t += 2 * 60
    get(headlines, "FRA")
    assert len(doc.calls) == 2


@pytest.mark.parametrize("body", ["Your query was too short.", "<html>Error</html>", "[1]", '"x"'])
def test_200_without_usable_json_is_unavailable(headlines, doc, body):
    doc.reply = lambda: httpx.Response(200, text=body)
    assert get(headlines, "FRA") == [UNAVAILABLE]


def test_failure_falls_back_to_the_cached_copy(headlines, doc, clock):
    [first] = get(headlines, "FRA")
    clock.t += 3600
    doc.reply = lambda: httpx.Response(200, text="<html>Error</html>")
    assert get(headlines, "FRA") == [first]


def test_connection_error_is_unavailable(headlines, doc):
    def fail():
        raise httpx.ConnectError("offline")

    doc.reply = fail
    assert get(headlines, "FRA") == [UNAVAILABLE]


def test_429_backs_off_60s_doubling_to_15_minutes(headlines, doc, clock):
    doc.reply = lambda: httpx.Response(429, text="slow down")
    for wait in [60, 120, 240, 480, 900, 900]:
        before = len(doc.calls)
        assert get(headlines, "FRA") == [UNAVAILABLE]
        assert len(doc.calls) == before + 1
        clock.t += wait - 1
        assert get(headlines, "DEU") == [UNAVAILABLE]
        assert len(doc.calls) == before + 1  # still backing off
        clock.t += 2
    doc.reply = lambda: httpx.Response(200, json={})
    assert get(headlines, "FRA")[0]["status"] == "ok"
    clock.t += 10
    doc.reply = lambda: httpx.Response(429)
    get(headlines, "DEU")
    clock.t += 61  # a success resets the backoff to 60 seconds
    before = len(doc.calls)
    get(headlines, "CHN")
    assert len(doc.calls) == before + 1


def test_a_request_nobody_waits_for_is_not_sent(headlines, doc):
    async def go():
        async def gone():
            return True

        return await headlines.get("FRA", abandoned=gone)

    assert asyncio.run(go()) == UNAVAILABLE
    assert doc.calls == []
