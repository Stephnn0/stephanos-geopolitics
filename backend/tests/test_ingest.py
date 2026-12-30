import asyncio
import logging
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from app import ingest
from app.db import connect, processed_stamps, save_file
from app.ingest import SyncStatus, fetch_file, latest_stamp, run_forever, sync, wanted_stamps
from tests.gdelt_rows import make_event, make_row, make_zip

LATEST = "20261225121500"
LASTUPDATE = (
    "150383 297a16b493de7cf6ca809a7cc31d0b93 "
    f"http://data.gdeltproject.org/gdeltv2/{LATEST}.export.CSV.zip\n"
    "318084 bb27f78ba45f69a17ea6ed7755e9f8ff "
    f"http://data.gdeltproject.org/gdeltv2/{LATEST}.mentions.CSV.zip\n"
    "10768507 ea8dde0beb0ba98810a92db068c0ce99 "
    f"http://data.gdeltproject.org/gdeltv2/{LATEST}.gkg.csv.zip\n"
)


def stamp_dt(stamp):
    return datetime.strptime(stamp, "%Y%m%d%H%M%S").replace(tzinfo=UTC)


def stamps_back(latest, n):
    t = stamp_dt(latest)
    return [(t - timedelta(minutes=15 * i)).strftime("%Y%m%d%H%M%S") for i in range(n)]


class FakeGdelt:
    """MockTransport handler: serves lastupdate.txt and one-event zips; records requests."""

    def __init__(self, missing=(), corrupt=(), offline=False):
        self.missing, self.corrupt, self.offline = set(missing), set(corrupt), offline
        self.files = []

    def __call__(self, request):
        if self.offline:
            raise httpx.ConnectError("no route to host", request=request)
        path = request.url.path
        if path.endswith("lastupdate.txt"):
            return httpx.Response(200, text=LASTUPDATE)
        stamp = path.rsplit("/", 1)[1].split(".")[0]
        self.files.append(stamp)
        if stamp in self.missing:
            return httpx.Response(404)
        if stamp in self.corrupt:
            return httpx.Response(200, content=b"this is not a zip")
        return httpx.Response(200, content=make_zip([make_row(id=int(stamp[-8:]), date_added=stamp)]))


def client_for(handler):
    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


@pytest.fixture
def conn(tmp_path):
    c = connect(tmp_path / "geo.db")
    yield c
    c.close()


def run(coro):
    return asyncio.run(coro)


# --- latest_stamp ---------------------------------------------------------------

def test_latest_stamp_picks_export_line():
    async def go():
        async with client_for(FakeGdelt()) as client:
            return await latest_stamp(client)

    assert run(go()) == LATEST


def test_latest_stamp_rejects_garbage():
    async def go():
        async with client_for(lambda r: httpx.Response(200, text="<html>oops</html>")) as client:
            await latest_stamp(client)

    with pytest.raises(ValueError):
        run(go())


# --- wanted_stamps ---------------------------------------------------------------

def test_wanted_stamps_one_hour():
    assert wanted_stamps("20261225121500", set(), 1) == [
        "20261225121500", "20261225120000", "20261225114500", "20261225113000",
    ]


def test_wanted_stamps_skips_loaded():
    have = {"20261225120000", "20261225113000"}
    assert wanted_stamps("20261225121500", have, 1) == ["20261225121500", "20261225114500"]


def test_wanted_stamps_crosses_midnight():
    assert wanted_stamps("20261226000000", set(), 1)[1] == "20261225234500"


# --- fetch_file ------------------------------------------------------------------

def test_fetch_file_parses_events():
    async def go():
        async with client_for(FakeGdelt()) as client:
            return await fetch_file(client, LATEST)

    (event,) = run(go())
    assert event.iso3 == "CHN"


def test_fetch_file_404_is_none():
    async def go():
        async with client_for(FakeGdelt(missing={LATEST})) as client:
            return await fetch_file(client, LATEST)

    assert run(go()) is None


# --- sync ------------------------------------------------------------------------

def test_first_sync_backfills_48_hours(conn):
    fake = FakeGdelt()

    async def go():
        async with client_for(fake) as client:
            return await sync(conn, client)

    status = run(go())
    assert len(fake.files) == 192
    assert status.files_total == status.files_loaded == 192
    assert status.last_error is None and status.last_success is not None
    assert len(processed_stamps(conn)) == 192


def test_sleep_gap_fetches_exactly_missing_files(conn):
    window = stamps_back(LATEST, 192)
    for stamp in window[24:]:  # data up to 6 hours ago
        save_file(conn, stamp, [])
    fake = FakeGdelt()

    async def go():
        async with client_for(fake) as client:
            return await sync(conn, client)

    run(go())
    assert sorted(fake.files) == sorted(window[:24])


def test_offline_sync_sets_error_and_keeps_data(conn):
    save_file(conn, "20261225000000", [make_event(id=42)])
    previous = SyncStatus(last_success=datetime(2026, 12, 25, tzinfo=UTC))

    async def go():
        async with client_for(FakeGdelt(offline=True)) as client:
            return await sync(conn, client, previous)

    status = run(go())
    assert status.last_error and "no route to host" in status.last_error
    assert status.last_success == datetime(2026, 12, 25, tzinfo=UTC)
    assert conn.execute("SELECT COUNT(*) FROM events").fetchone()[0] == 1


def test_404_does_not_stop_others_and_is_retried(conn):
    missing = stamps_back(LATEST, 3)[2]
    fake = FakeGdelt(missing={missing})

    async def go():
        async with client_for(fake) as client:
            await sync(conn, client)
            fake.files.clear()
            await sync(conn, client)

    run(go())
    assert missing not in processed_stamps(conn)
    assert len(processed_stamps(conn)) == 191
    assert fake.files == [missing]  # second sync retries only the missing file


def test_404_older_than_a_day_is_given_up(conn):
    old = stamps_back(LATEST, 100)[99]  # ~24.75 h before latest
    fake = FakeGdelt(missing={old})

    async def go():
        async with client_for(fake) as client:
            await sync(conn, client)

    run(go())
    assert old in processed_stamps(conn)  # not asked for again
    assert [r["stamp"] for r in conn.execute("SELECT stamp FROM files WHERE missing")] == [old]


def test_corrupt_zip_is_logged_and_not_marked(conn, caplog):
    bad = stamps_back(LATEST, 2)[1]
    fake = FakeGdelt(corrupt={bad})

    async def go():
        async with client_for(fake) as client:
            return await sync(conn, client)

    with caplog.at_level(logging.WARNING, logger="app.ingest"):
        status = run(go())
    assert bad not in processed_stamps(conn)
    assert bad in caplog.text
    assert status.last_error is not None


def test_sync_downloads_at_most_four_at_once(conn):
    active, peak = 0, 0

    async def handler(request):
        nonlocal active, peak
        active += 1
        peak = max(peak, active)
        await asyncio.sleep(0.001)
        active -= 1
        return FakeGdelt()(request)

    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            await sync(conn, client)

    run(go())
    assert 1 < peak <= 4


# --- run_forever -----------------------------------------------------------------

def test_run_forever_syncs_prunes_and_sleeps(conn, monkeypatch):
    calls = []

    async def fake_sync(c, client, status):
        calls.append("sync")
        raise RuntimeError("boom")  # a failing sync must not kill the loop

    def fake_prune(c, now, days):
        calls.append(("prune", days))
        return 0

    def fake_step(name):
        return lambda *args: calls.append(name)

    class Stop(Exception):
        pass

    async def fake_sleep(seconds):
        calls.append(("sleep", seconds))
        if calls.count("sync") == 2:
            raise Stop

    monkeypatch.setattr(ingest, "sync", fake_sync)
    monkeypatch.setattr(ingest, "prune", fake_prune)
    monkeypatch.setattr(ingest, "roll_up", fake_step("roll up"), raising=False)
    monkeypatch.setattr(ingest, "prune_daily", fake_step("prune daily"), raising=False)
    monkeypatch.setattr(ingest, "check_signposts", fake_step("signposts"), raising=False)
    monkeypatch.setattr(ingest.asyncio, "sleep", fake_sleep)

    with pytest.raises(Stop):
        run(run_forever(conn, None, SyncStatus()))
    assert calls == ["sync", "roll up", ("prune", 14), "prune daily", "signposts", ("sleep", 300)] * 2


def test_nothing_is_pruned_when_summarising_fails(conn, monkeypatch):
    """Else events would be deleted before their day was summarised."""
    calls = []

    class Stop(Exception):
        pass

    async def fake_sync(c, client, status):
        pass

    def broken(c):
        calls.append("roll up")
        raise RuntimeError("disk full")

    async def fake_sleep(seconds):
        raise Stop

    monkeypatch.setattr(ingest, "sync", fake_sync)
    monkeypatch.setattr(ingest, "roll_up", broken, raising=False)
    monkeypatch.setattr(ingest, "prune", lambda *args: calls.append("prune"))
    monkeypatch.setattr(ingest.asyncio, "sleep", fake_sleep)
    with pytest.raises(Stop):
        run(run_forever(conn, None, SyncStatus()))
    assert calls == ["roll up"]


def test_uses_https():
    assert ingest.LASTUPDATE_URL.startswith("https://")


def test_offline_and_syncing_flags(conn):
    seen = []
    status = SyncStatus()
    fake = FakeGdelt()

    def handler(request):
        if not request.url.path.endswith("lastupdate.txt"):
            seen.append((status.syncing, status.offline))
        return fake(request)

    async def go(h):
        async with client_for(h) as client:
            await sync(conn, client, status)

    run(go(FakeGdelt(offline=True)))
    assert (status.offline, status.syncing) == (True, False)
    run(go(handler))
    assert set(seen) == {(True, False)}
    assert (status.offline, status.syncing) == (False, False)
