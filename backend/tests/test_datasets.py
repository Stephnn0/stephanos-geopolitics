import asyncio
import json
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from app.datasets import Dataset, DatasetClient
from app.db import connect


def parse(bodies):
    return [json.loads(b)["n"] for b in bodies]


DS = Dataset("demo", ("https://example.com/a", "https://example.com/b"), parse, timedelta(days=1))


class World:
    """A clock, a pretend internet and a client using both."""

    def __init__(self, path):
        connect(path).close()
        self.now = datetime(2026, 12, 29, tzinfo=UTC)
        self.calls = 0
        self.reply = lambda request: httpx.Response(200, json={"n": 1})
        http = httpx.AsyncClient(transport=httpx.MockTransport(self.handle))
        self.client = DatasetClient(http, path, lambda: self.now)

    async def handle(self, request):
        self.calls += 1
        await asyncio.sleep(0)
        return self.reply(request)

    def get(self):
        return asyncio.run(self.client.get(DS))


@pytest.fixture
def world(tmp_path):
    return World(tmp_path / "geo.db")


def test_downloads_every_url_then_reuses_the_saved_copy(world):
    first = world.get()
    assert (first.value, first.fetched_at, first.stale) == ([1, 1], world.now, False)
    world.now += timedelta(hours=23)
    assert world.get() == first
    assert world.calls == 2


def test_an_expired_copy_is_downloaded_again(world):
    world.get()
    world.now += timedelta(days=2)
    world.reply = lambda request: httpx.Response(200, json={"n": 2})
    assert world.get().value == [2, 2]


@pytest.mark.parametrize("status", [200, 500])
def test_html_error_page_keeps_saved_copy(world, status):
    saved = world.get()
    world.now += timedelta(days=2)
    world.reply = lambda request: httpx.Response(status, text="<html>busy</html>")
    again = world.get()
    assert (again.value, again.fetched_at, again.stale) == (saved.value, saved.fetched_at, True)


def test_nothing_saved_and_offline_gives_none(world):
    def offline(request):
        raise httpx.ConnectError("offline", request=request)

    world.reply = offline
    assert world.get() is None


def test_a_failure_is_not_retried_at_once(world):
    world.reply = lambda request: httpx.Response(500)
    world.get()
    calls = world.calls
    world.get()
    assert world.calls == calls
    world.now += timedelta(minutes=6)
    world.get()
    assert world.calls > calls


def test_simultaneous_calls_download_once(world):
    async def both():
        return await asyncio.gather(world.client.get(DS), world.client.get(DS))

    asyncio.run(both())
    assert world.calls == 2  # one per URL


def test_a_source_can_name_the_file_to_fetch_next(world):
    ds = Dataset("two-step", ("https://example.com/index",), parse, timedelta(days=1),
                 follow=lambda bodies: (json.loads(bodies[0])["next"],))
    asked = []

    def reply(request):
        asked.append(str(request.url))
        return httpx.Response(200, json={"next": "https://example.com/run7", "n": len(asked)})

    world.reply = reply
    assert asyncio.run(world.client.get(ds)).value == [2]
    assert asked == ["https://example.com/index", "https://example.com/run7"]
