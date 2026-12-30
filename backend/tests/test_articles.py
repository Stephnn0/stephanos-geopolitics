"""Reading GDELT's article files, storing who wrote what, and counting it."""

import asyncio
import io
import zipfile
from datetime import timedelta

import httpx
import pytest

from app.articles import parse_articles_zip, prune_articles, stories, sync_articles, top_outlets, top_reporters, totals, trim_people
from app.daily import prune_daily, roll_up
from tests.conftest import LATEST

STAMP = "20261225120000"


def gkg(*rows) -> bytes:
    """(url, authors, title[, people]) -> a zipped article file of 27 columns."""
    lines = []
    for url, authors, title, *named in rows:  # a name in capitals goes in the list of all names
        row = [""] * 27
        row[4] = url
        row[11] = "".join(n for n in named if n.islower())
        row[23] = ";".join(f"{n},10" for n in named if not n.islower())
        row[26] = (f"<PAGE_AUTHORS>{authors}</PAGE_AUTHORS>" if authors else "") + f"<PAGE_TITLE>{title}</PAGE_TITLE>"
        lines.append("\t".join(row))
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        z.writestr("x.csv", "\n".join([*lines, "broken\trow", ""]))
    return out.getvalue()


def web(files: dict[str, bytes]):
    asked = []

    def handler(request):
        asked.append(request.url.path)
        body = files.get(request.url.path.split("/")[-1][:14])
        return httpx.Response(200, content=body) if body else httpx.Response(404)

    return httpx.AsyncClient(transport=httpx.MockTransport(handler)), asked


def run(conn, files):
    client, asked = web(files)
    asyncio.run(sync_articles(conn, client))
    return asked


def test_only_wanted_addresses_are_read():
    body = gkg(("https://a.com/1", "Ann Lee", "Rain &amp; sun"), ("https://a.com/2", "", "Other"))
    assert parse_articles_zip(body, {"https://a.com/1"}) == [("https://a.com/1", "Rain & sun", ["Ann Lee"], [])]


def test_a_file_is_stored_once_and_only_for_stories_in_the_app(seed):
    seed.add(url="https://www.a.com/1")
    seed.add(2, url="https://b.com/2")  # two events from one article
    body = gkg(("https://www.a.com/1", "Ann Lee", "One"), ("https://b.com/2", "Ann Lee;Bo Ray", "Two"), ("https://c.com/3", "Cy Fox", "Sport"))
    assert len(run(seed.conn, {STAMP: body})) == 1
    assert run(seed.conn, {STAMP: body}) == []
    assert [(r["name"], r["stories"], r["outlets"]) for r in top_reporters(seed.conn, 7)] == [
        ("Ann Lee", 2, ["a.com", "b.com"]), ("Bo Ray", 1, ["b.com"])]


def test_a_missing_or_broken_file_is_tried_again(seed):
    seed.add(url="https://a.com/1")
    run(seed.conn, {})
    run(seed.conn, {STAMP: b"not a zip"})
    run(seed.conn, {STAMP: gkg(("https://a.com/1", "Ann Lee", "One"))})
    assert len(top_reporters(seed.conn, 7)) == 1


def test_only_the_last_twelve_hours_are_fetched_newest_first(seed):
    seed.coverage(24)
    asked = run(seed.conn, {})
    assert len(asked) == 48 and STAMP in asked[0]


def test_outlets_count_articles_not_events(seed):
    seed.add(3, url="https://www.a.com/1")
    seed.add(1, url="https://m.a.com/2")
    seed.add(1, url="https://b.com/1")
    roll_up(seed.conn)
    assert [(o["domain"], o["stories"]) for o in top_outlets(seed.conn, 7)] == [("a.com", 2), ("b.com", 1)]


def test_days_summarised_before_outlets_were_counted_are_filled_in(seed):
    seed.add(url="https://a.com/1")
    roll_up(seed.conn)
    seed.conn.execute("DELETE FROM daily_outlet")
    seed.conn.commit()
    roll_up(seed.conn)
    assert len(top_outlets(seed.conn, 7)) == 1


def test_counts_outlive_the_articles(seed):
    seed.add(url="https://a.com/1")
    roll_up(seed.conn)
    run(seed.conn, {STAMP: gkg(("https://a.com/1", "Ann Lee", "One"))})
    assert [s["title"] for s in stories(seed.conn, reporter="Ann Lee")] == ["One"]
    later = LATEST + timedelta(days=20)
    prune_articles(seed.conn, later, 14)
    prune_daily(seed.conn, later)
    assert stories(seed.conn, reporter="Ann Lee") == []
    assert len(top_reporters(seed.conn, 400)) == len(top_outlets(seed.conn, 400)) == 1
    prune_daily(seed.conn, LATEST + timedelta(days=500))
    assert top_reporters(seed.conn, 400) == top_outlets(seed.conn, 400) == []


def test_the_period_ends_at_the_newest_day_stored(seed):
    seed.add(url="https://old.com/1", ago=24 * 10)
    seed.add(url="https://new.com/1")
    roll_up(seed.conn)
    assert [o["domain"] for o in top_outlets(seed.conn, 7)] == ["new.com"]
    assert len(top_outlets(seed.conn, 30)) == 2


@pytest.mark.parametrize("by", [{"reporter": "Ann Lee"}, {"outlet": "a.com"}])
def test_stories_are_newest_first(seed, by):
    seed.add(url="https://a.com/1", ago=1)
    seed.add(url="https://a.com/2")
    run(seed.conn, {STAMP: gkg(("https://a.com/2", "Ann Lee", "New")), "20261225110000": gkg(("https://a.com/1", "Ann Lee", "Old"))})
    assert [(s["title"], s["domain"]) for s in stories(seed.conn, **by)] == [("New", "a.com"), ("Old", "a.com")]


def test_a_website_credited_by_another_is_not_a_reporter(seed):
    seed.add(url="https://b.com/1")
    run(seed.conn, {STAMP: gkg(("https://b.com/1", "Al Jazeera;Ann Lee", "One"))})
    seed.conn.execute("INSERT INTO outlet_names VALUES ('aljazeera.com', 'Al Jazeera', '')")
    assert [r["name"] for r in top_reporters(seed.conn, 7)] == ["Ann Lee"]
    assert totals(seed.conn, 7)["reporter_count"] == 1


def test_people_in_the_stories_are_counted_per_country(seed):
    seed.add(url="https://a.com/1", iso3="FRA")
    seed.add(url="https://a.com/1", iso3="DEU")
    seed.add(url="https://a.com/2", iso3="FRA")
    body = gkg(("https://a.com/1", "", "One", "emmanuel macron;olaf scholz"), ("https://a.com/2", "", "Two", "emmanuel macron"))
    run(seed.conn, {STAMP: body})
    run(seed.conn, {STAMP: body})
    assert {tuple(r) for r in seed.conn.execute("SELECT iso3, name, n FROM daily_person")} == {
        ("FRA", "Emmanuel Macron", 2), ("DEU", "Emmanuel Macron", 1), ("FRA", "Olaf Scholz", 1), ("DEU", "Olaf Scholz", 1),
    }


def test_a_finished_day_keeps_only_its_main_people(seed):
    seed.conn.executemany("INSERT INTO daily_person VALUES ('FRA', ?, ?, ?)", [
        (day, f"Person {i}", i) for day in ("2026-12-24", "2026-12-25") for i in range(1, 31)])
    trim_people(seed.conn, LATEST)
    left = seed.conn.execute("SELECT day, COUNT(*), MIN(n) FROM daily_person GROUP BY day ORDER BY day").fetchall()
    assert [tuple(r) for r in left] == [("2026-12-24", 20, 11), ("2026-12-25", 30, 1)]


def test_a_leader_left_out_of_the_list_of_people_still_counts():
    body = gkg(("https://a.com/1", "", "One", "olaf scholz", "Emmanuel Macron"))
    assert parse_articles_zip(body, {"https://a.com/1"})[0][3] == ["Olaf Scholz", "Emmanuel Macron"]
