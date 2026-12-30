"""Backfill and polling of GDELT 2.0 export files."""

from __future__ import annotations

import asyncio
import logging
import re
import sqlite3
import zipfile
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx

from app.articles import prune_articles, sync_articles, trim_people
from app.daily import prune_daily, roll_up
from app.db import connect, give_up, latest_events, processed_stamps, prune, save_file
from app.gdelt import CATEGORY_LABELS, Event, parse_zip
from app.notes import check_signposts
from app.outlets import name_outlets
from app.past import load_past
from app.summaries import add_summaries, prune_summaries
from app.top import top_news

log = logging.getLogger(__name__)

BASE_URL = "https://data.gdeltproject.org/gdeltv2"  # http:// now 301s to https://
LASTUPDATE_URL = f"{BASE_URL}/lastupdate.txt"
LOOKBACK_HOURS = 48  # every sync looks this far back: covers first-run backfill and sleep gaps
GIVE_UP_HOURS = 24  # a file still 404 this long after it was due is marked done (empty)
MAX_PARALLEL = 4
POLL_SECONDS = 300
RETENTION_DAYS = 14
SHOWN = 30  # events in the latest list
STAMP_FORMAT = "%Y%m%d%H%M%S"

_EXPORT_URL = re.compile(r"/(\d{14})\.export\.CSV\.zip$")


@dataclass
class SyncStatus:
    last_success: datetime | None = None
    last_error: str | None = None
    files_loaded: int = 0
    files_total: int = 0
    offline: bool = False  # the last attempt could not reach GDELT at all
    syncing: bool = False  # files are being downloaded right now
    busy: asyncio.Lock = field(default_factory=asyncio.Lock)  # held by whichever check is under way


async def latest_stamp(client: httpx.AsyncClient) -> str:
    """Stamp of the newest export file, from lastupdate.txt. ValueError if it can't be found."""
    resp = await client.get(LASTUPDATE_URL)
    resp.raise_for_status()
    for line in resp.text.splitlines():
        parts = line.split()
        if parts and (m := _EXPORT_URL.search(parts[-1])):
            return m.group(1)
    raise ValueError("lastupdate.txt has no .export.CSV.zip line")


def _parse_stamp(stamp: str) -> datetime:
    return datetime.strptime(stamp, STAMP_FORMAT).replace(tzinfo=UTC)


def wanted_stamps(latest: str, have: set[str], hours: int) -> list[str]:
    """The `hours * 4` 15-minute stamps ending at `latest`, minus those in `have`, newest first."""
    t = _parse_stamp(latest)
    every = (t - timedelta(minutes=15 * i) for i in range(hours * 4))
    return [s for s in (d.strftime(STAMP_FORMAT) for d in every) if s not in have]


async def fetch_file(client: httpx.AsyncClient, stamp: str) -> list[Event] | None:
    """Download and parse one export file. None on 404 (not published yet, or never).

    Raises httpx.HTTPError on other failures and zipfile.BadZipFile on a corrupt archive.
    """
    resp = await client.get(f"{BASE_URL}/{stamp}.export.CSV.zip")
    if resp.status_code == 404:
        return None
    resp.raise_for_status()
    return await asyncio.to_thread(parse_zip, resp.content)


async def sync(
    conn: sqlite3.Connection, client: httpx.AsyncClient, status: SyncStatus | None = None
) -> SyncStatus:
    """Load every missing file from the last LOOKBACK_HOURS, newest first. Never raises.

    `status` is updated in place as files load, so the UI can show backfill progress.
    """
    status = status if status is not None else SyncStatus()
    try:
        latest = await latest_stamp(client)
    except (httpx.HTTPError, ValueError) as exc:
        status.last_error = f"Could not reach GDELT: {exc}"
        status.offline = True
        log.warning(status.last_error)
        return status

    status.offline = False
    have = await asyncio.to_thread(processed_stamps, conn)
    wanted = wanted_stamps(latest, have, LOOKBACK_HOURS)
    status.files_total, status.files_loaded = len(wanted), 0
    give_up_before = _parse_stamp(latest) - timedelta(hours=GIVE_UP_HOURS)
    downloads = asyncio.Semaphore(MAX_PARALLEL)
    db_lock = asyncio.Lock()  # one connection: never use it from two threads at once
    errors: list[str] = []

    async def load(stamp: str) -> None:
        async with downloads:
            try:
                events = await fetch_file(client, stamp)
            except (httpx.HTTPError, zipfile.BadZipFile) as exc:
                errors.append(f"{stamp}: {exc}")
                log.warning("GDELT file %s failed: %s", stamp, exc)
                return
        if events is None:
            if _parse_stamp(stamp) >= give_up_before:
                return  # not published yet: retry on the next sync
            async with db_lock:  # still missing after a day: stop asking
                await asyncio.to_thread(give_up, conn, stamp)
        else:
            async with db_lock:
                await asyncio.to_thread(save_file, conn, stamp, events)
        status.files_loaded += 1

    status.syncing = True
    try:
        await asyncio.gather(*(load(stamp) for stamp in wanted))
    finally:
        status.syncing = False

    if errors:
        status.last_error = f"{len(errors)} of {len(wanted)} files failed; first: {errors[0]}"
    else:
        status.last_error = None
        status.last_success = datetime.now(UTC)
    log.info("sync: loaded %d of %d files", status.files_loaded, status.files_total)
    return status


async def refresh(path: Path, client: httpx.AsyncClient, status: SyncStatus) -> None:
    """Check for new files now. Does nothing if a check is already under way."""
    if status.busy.locked():
        return
    async with status.busy:
        conn = await asyncio.to_thread(connect, path)  # its own: the loop may be using the other one
        try:
            await sync(conn, client, status)
        finally:
            conn.close()


async def run_forever(
    conn: sqlite3.Connection, client: httpx.AsyncClient, status: SyncStatus | None = None
) -> None:
    """sync, summarise, prune, check signposts, sleep POLL_SECONDS, forever.

    An unexpected error is logged, not fatal.
    """
    status = status if status is not None else SyncStatus()
    while True:
        try:
            async with status.busy:
                await sync(conn, client, status)
        except Exception as exc:  # sync never raises by design; this is a last resort
            status.last_error = f"Unexpected error: {exc}"
            log.exception("sync failed")
        try:
            now = datetime.now(UTC)
            await asyncio.to_thread(roll_up, conn)  # first: pruning removes what it reads
            await asyncio.to_thread(prune, conn, now, RETENTION_DAYS)
            await asyncio.to_thread(prune_articles, conn, now, RETENTION_DAYS)
            await asyncio.to_thread(prune_summaries, conn)
            await asyncio.to_thread(prune_daily, conn, now)
            await asyncio.to_thread(trim_people, conn, now)
        except Exception:
            log.exception("summarising or pruning failed")
        try:
            await asyncio.to_thread(check_signposts, conn, datetime.now(UTC))
        except Exception:
            log.exception("checking signposts failed")
        try:  # what the page shows first, so its descriptions are ready before anyone looks
            shown = await asyncio.to_thread(lambda: [*top_news(conn), *latest_events(conn, list(CATEGORY_LABELS), SHOWN)])
            await add_summaries(conn, client, [e["url"] for e in shown])
        except Exception:
            log.exception("loading descriptions failed")
        try:  # last, because the first round downloads the most
            await name_outlets(conn, client)
            await sync_articles(conn, client)
        except Exception:
            log.exception("loading articles failed")
        try:
            await load_past(conn, client, datetime.now(UTC).date(), only_new=True)
        except Exception:
            log.exception("loading the archive failed")
        await asyncio.sleep(POLL_SECONDS)
