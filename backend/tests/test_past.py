"""The archive since 2020: which days, what is kept, and what the API says about it."""

import asyncio
import io
import zipfile
from datetime import date

import httpx
import pytest

from app.past import FIRST_DAY, PER_YEAR, load_past, parse_events, parse_people, sample_days
from tests.gdelt_rows import make_row


def old_row(**changes) -> list[str]:
    """The daily archive has 58 columns: no ADM2 codes, and a date without a time."""
    row = make_row(**{"sqldate": "20230314", "date_added": "20230315", **changes})
    return [v for i, v in enumerate(row) if i not in (39, 47, 55)]


def zipped(lines: list[str]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("day.csv", "\n".join(lines) + "\n")
    return buf.getvalue()


def events_zip(rows) -> bytes:
    return zipped(["\t".join(r) for r in rows])


HEADER = "DATE\tNUMARTS\tCOUNTS\tTHEMES\tLOCATIONS\tPERSONS\tORGANIZATIONS\tTONE\tCAMEOEVENTIDS\tSOURCES\tSOURCEURLS"


def people_zip(*rows: tuple[str, str]) -> bytes:
    return zipped([HEADER, *(f"20230315\t1\t\t\t\t{names}\t\t\t{ids}\tx.com\thttps://x.com/a" for names, ids in rows)])


def test_one_day_a_week_since_2020_and_only_published_ones():
    days = sample_days(date(2020, 1, 23))
    assert days == [date(2020, 1, 1), date(2020, 1, 8), date(2020, 1, 15)]  # the 22nd is too recent
    assert FIRST_DAY == date(2020, 1, 1)


def test_old_rows_are_read_like_new_ones():
    [event] = parse_events(events_zip([old_row(id=7)]))
    assert (event.id, event.iso3, event.lat, event.place) == (7, "CHN", 39.9289, "Beijing, Beijing, China")
    assert (event.added_at.date(), event.url) == (date(2023, 3, 15), "https://example.com/story")


def test_people_are_tied_to_events_by_id():
    by_country, by_event = parse_people(
        people_zip(("joe biden;xi jinping", "1,2"), ("xi jinping", "1"), ("tom cruise", "999")), {1: "CHN", 2: "USA"}
    )
    assert by_country == {"CHN": {"Joe Biden": 1, "Xi Jinping": 2}, "USA": {"Joe Biden": 1, "Xi Jinping": 1}}
    assert by_event[1][0] == "Xi Jinping"  # named most often first


def test_a_town_in_any_story_of_the_day_is_not_a_person():
    row = "20230315\t1\t\t\t{}\t{}\t\t\t{}\tx.com\thttps://x.com/a"
    body = zipped([HEADER, row.format("", "los angeles;gavin newsom", "1"),
                   row.format("3#Los Angeles, California, United States#US#USCA#34#-118#1662328", "", "")])
    assert parse_people(body, {1: "USA"}) == ({"USA": {"Gavin Newsom": 1}}, {1: ["Gavin Newsom"]})


class Archive:
    """Serves files by name; anything else is a 404. Remembers what was asked for."""

    def __init__(self, files: dict[str, bytes]):
        self.files, self.asked = files, []
        self.client = httpx.AsyncClient(transport=httpx.MockTransport(self.reply))

    def reply(self, request: httpx.Request) -> httpx.Response:
        name = request.url.path.rsplit("/", 1)[1]
        self.asked.append(name)
        assert request.url.host == "data.gdeltproject.org" and request.url.scheme == "https"
        return httpx.Response(200, content=self.files[name]) if name in self.files else httpx.Response(404)


def rows_for(n: int, start: int = 1, **changes) -> list[list[str]]:
    return [old_row(id=start + i, url=f"https://news.example/{start + i}", actor1=f"ACTOR {start + i}",
                    mentions=500 - i, **changes) for i in range(n)]


def test_a_day_is_stored_with_sources_people_and_all_counts(seed):
    archive = Archive({
        "20200101.export.CSV.zip": events_zip(rows_for(30, quad=4) + rows_for(1, 100, quad=1, root_code="04", event_code="040")),
        "20200101.gkg.csv.zip": people_zip(("xi jinping", "1,2")),
    })
    asyncio.run(load_past(seed.conn, archive.client, date(2020, 1, 4)))
    rows = seed.conn.execute("SELECT * FROM past_events ORDER BY place_in_day").fetchall()
    assert len(rows) == 10  # the day's main events only
    assert (rows[0]["id"], rows[0]["domain"], rows[0]["people"]) == (1, "news.example", '["Xi Jinping"]')
    assert rows[9]["people"] == "[]"
    counts = {r["category"]: r["n"] for r in seed.conn.execute("SELECT category, n FROM past_totals WHERE iso3 = 'CHN'")}
    assert counts == {"violence": 30, "cooperation": 1}  # everything is counted, not just what is kept
    assert [tuple(r) for r in seed.conn.execute("SELECT iso3, name, n FROM past_people")] == [("CHN", "Xi Jinping", 1)]


def test_reports_of_one_thing_take_one_place(seed):
    same = [old_row(id=i, url=f"https://site{i}.example/a", mentions=50) for i in range(1, 6)]
    archive = Archive({"20200101.export.CSV.zip": events_zip(same)})
    asyncio.run(load_past(seed.conn, archive.client, date(2020, 1, 4)))
    assert seed.conn.execute("SELECT COUNT(*) FROM past_events").fetchone()[0] == 1
    assert seed.conn.execute("SELECT SUM(n) FROM past_totals").fetchone()[0] == 5


def test_a_year_keeps_100_events_spread_over_its_weeks(seed):
    files = {f"{d:%Y%m%d}.export.CSV.zip": events_zip(rows_for(10, 1000 * i + 1))
             for i, d in enumerate(sample_days(date(2020, 6, 20)))}
    asyncio.run(load_past(seed.conn, Archive(files).client, date(2020, 6, 20)))
    kept = seed.conn.execute("SELECT day, COUNT(*) FROM past_events GROUP BY day").fetchall()
    assert sum(n for _, n in kept) == PER_YEAR == 100
    assert len(kept) == len(files)  # 25 weeks, so about 4 each and none left out
    assert {n for _, n in kept} == {4}


def test_a_missing_day_is_replaced_by_the_next_and_nothing_is_fetched_twice(seed):
    archive = Archive({"20200103.export.CSV.zip": events_zip(rows_for(2))})
    asyncio.run(load_past(seed.conn, archive.client, date(2020, 1, 9)))
    assert archive.asked[:3] == ["20200101.export.CSV.zip", "20200102.export.CSV.zip", "20200103.export.CSV.zip"]
    archive.asked.clear()
    asyncio.run(load_past(seed.conn, archive.client, date(2020, 1, 9)))
    assert archive.asked == []


def test_a_failed_download_is_tried_again_next_time(seed):
    broken = httpx.AsyncClient(transport=httpx.MockTransport(lambda r: httpx.Response(500)))
    assert asyncio.run(load_past(seed.conn, broken, date(2020, 1, 4))) == (0, 1)
    archive = Archive({"20200101.export.CSV.zip": events_zip(rows_for(2))})
    assert asyncio.run(load_past(seed.conn, archive.client, date(2020, 1, 4))) == (1, 0)


def test_the_app_itself_only_adds_new_weeks_to_a_history_someone_asked_for(seed):
    archive = Archive({})
    asyncio.run(load_past(seed.conn, archive.client, date(2020, 1, 30), only_new=True))
    assert archive.asked == []  # never a surprise download of many gigabytes
    archive.files["20200108.export.CSV.zip"] = events_zip(rows_for(1))
    seed.conn.execute("INSERT INTO past_days VALUES ('2020-01-08', '20200108', 1, '')")
    seed.conn.commit()
    asyncio.run(load_past(seed.conn, archive.client, date(2020, 1, 17), only_new=True))
    assert archive.asked[0] == "20200115.export.CSV.zip"


@pytest.fixture
def filled(seed):
    """Two weeks of 2020 and one of 2021 for France."""
    ins = seed.conn.executemany
    ins("INSERT INTO past_days VALUES (?, ?, 1, '')", [(d, d) for d in ("2020-01-01", "2020-01-08", "2021-01-06")])
    ins("INSERT INTO past_totals VALUES ('FRA', ?, ?, ?, ?, ?, ?)", [
        ("2020-01-01", "violence", 20, 0, 200, 200), ("2020-01-08", "cooperation", 30, 0, 0, 250),
        ("2021-01-06", "cooperation", 5, 0, 0, 50),
    ])
    ins("INSERT INTO past_people VALUES ('FRA', ?, ?, ?)", [
        ("2020-01-01", "One Week", 90), ("2020-01-01", "Both Weeks", 3), ("2020-01-08", "Both Weeks", 4),
    ])
    ins("""INSERT INTO past_events VALUES (?, '2020-01-01', 'FRA', 'violence', 'POLICE', '', 'FRA', NULL, 4, -9, ?, 'Paris',
           ?, 'lemonde.fr', '["Both Weeks"]', ?)""", [(1, 50, "https://lemonde.fr/1", 1), (2, 40, "https://lemonde.fr/2", 2)])
    seed.conn.commit()


def test_years_and_months_with_their_tension(client, filled):
    body = client.get("/api/country/FRA/past").json()
    assert body["years"] == [
        {"year": 2020, "events": 50, "conflicts": 20, "score": 40.0},  # 100 * 200 / (450 + 50)
        {"year": 2021, "events": 5, "conflicts": 0, "score": None},  # too few to say
    ]
    assert body["months"] == [
        {"month": "2020-01", "score": 40.0, "bad": 10, "good": 15},  # a normal day: two were read
        *({"month": f"2020-{m:02}", "score": None, "bad": None, "good": None} for m in range(2, 13)),  # none was read
        {"month": "2021-01", "score": None, "bad": 0, "good": 5},
    ]


def test_one_year_has_events_people_and_websites(client, filled):
    body = client.get("/api/country/FRA/past/2020").json()
    assert [p["name"] for p in body["people"]] == ["Both Weeks", "One Week"]  # weeks count before mentions
    assert body["people"][0] == {"name": "Both Weeks", "weeks": 2, "stories": 7}
    assert body["websites"] == [{"domain": "lemonde.fr", "events": 2}]
    first = body["events"][0]
    assert (first["day"], first["url"], first["people"]) == ("2020-01-01", "https://lemonde.fr/1", ["Both Weeks"])
    assert [c["iso3"] for c in first["involved"]] == ["FRA"]
    assert client.get("/api/country/XXX/past/2020").status_code == 404


def test_without_the_archive_the_answer_is_empty(client):
    assert client.get("/api/country/FRA/past").json() == {"years": [], "months": []}


def test_people_this_week(client, seed):
    seed.conn.executemany("INSERT INTO daily_person VALUES ('FRA', ?, ?, ?)", [
        ("2026-12-25", "New Name", 2), ("2026-12-24", "New Name", 2), ("2026-12-25", "Loud Name", 9), ("2026-12-01", "Old Name", 99),
    ])
    seed.conn.commit()
    assert client.get("/api/country/FRA/people").json() == [
        {"name": "New Name", "days": 2, "stories": 4}, {"name": "Loud Name", "days": 1, "stories": 9},
    ]
