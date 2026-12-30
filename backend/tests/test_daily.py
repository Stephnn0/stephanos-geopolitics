"""Daily summaries, which outlive the raw events, and what counts as unusual."""

from datetime import UTC, datetime, timedelta

import pytest

from app.daily import pair_history, prune_daily, roll_up, unusual
from app.db import connect, prune, give_up, save_file
from tests.gdelt_rows import make_event

NOW = datetime(2026, 12, 25, 0, 0, tzinfo=UTC)  # the newest file: 24 h window = 24 December


class Days:
    def __init__(self, path):
        self.conn, self.next_id = connect(path), 1

    def add(self, back: int, conflicts: int = 0, files: int = 96, **changes) -> None:
        """One UTC day, `back` days before 25 December, with that many conflict events."""
        start = NOW - timedelta(days=back)
        for i in range(files):
            at = start + timedelta(minutes=15 * i)
            events = []
            if i == 1:
                for _ in range(conflicts):
                    fields = {"iso3": "CHN", "quad_class": 4, "url": f"https://x/{self.next_id}", **changes}
                    events.append(make_event(id=self.next_id, added_at=at, **fields))
                    self.next_id += 1
            save_file(self.conn, at.strftime("%Y%m%d%H%M%S"), events)

    def close(self):
        save_file(self.conn, NOW.strftime("%Y%m%d%H%M%S"), [])
        roll_up(self.conn)
        return unusual(self.conn)


@pytest.fixture
def days(tmp_path):
    d = Days(tmp_path / "geo.db")
    yield d
    d.conn.close()


def dump(conn):
    return [tuple(r) for t in ("daily_country", "daily_pair", "daily_coverage")
            for r in conn.execute(f"SELECT * FROM {t} ORDER BY 1, 2, 3" if t != "daily_coverage" else f"SELECT * FROM {t}")]


def test_rolling_up_twice_changes_nothing(days):
    days.add(2, 3)
    roll_up(days.conn)
    first = dump(days.conn)
    roll_up(days.conn)
    assert first and dump(days.conn) == first


def test_a_day_keeps_its_summary_after_its_events_are_pruned(days):
    days.add(2, 5)
    roll_up(days.conn)
    before = dump(days.conn)
    prune(days.conn, NOW - timedelta(days=1.5), days=0)  # removes half of that day
    roll_up(days.conn)
    assert dump(days.conn) == before


def test_a_late_file_updates_its_day(days):
    days.add(2, 5, files=50)
    roll_up(days.conn)
    at = NOW - timedelta(days=2) + timedelta(hours=20)
    save_file(days.conn, at.strftime("%Y%m%d%H%M%S"), [make_event(id=999, added_at=at, quad_class=4)])
    roll_up(days.conn)
    row = days.conn.execute("SELECT conflicts FROM daily_country WHERE iso3 = 'CHN'").fetchone()
    assert row["conflicts"] == 6


def test_unusual_needs_seven_full_days(days):
    for back in range(2, 8):
        days.add(back, 20)
    days.add(8, 20, files=60)  # partial: the app was off
    days.add(1, 60)
    result = days.close()
    assert (result["ready"], result["days"], result["countries"]) == (False, 6, [])


def baseline(days, normal, today):
    for back in range(2, 9):
        days.add(back, normal)
    days.add(1, today)
    return days.close()


def test_three_times_the_normal_level_is_flagged(days):
    result = baseline(days, 20, 60)
    assert result["ready"] and result["days"] == 7
    assert result["countries"] == [
        {"iso3": "CHN", "iso2": "CN", "name": "China", "conflicts": 60, "normal": 20, "times": 3.0}
    ]


@pytest.mark.parametrize("normal,today", [(20, 24), (2, 8), (0, 9)])
def test_small_changes_are_not_flagged(days, normal, today):
    assert baseline(days, normal, today)["countries"] == []


def test_a_normally_quiet_country_has_no_multiple(days):
    assert baseline(days, 0, 12)["countries"][0]["times"] is None


def test_pair_history_joins_both_directions_and_marks_gaps(days):
    days.add(5, 2, actor1_iso3="USA", actor2_iso3="CHN", goldstein=-6.0)
    days.add(3, 1, files=50, actor1_iso3="CHN", actor2_iso3="USA", quad_class=1, goldstein=4.0)
    roll_up(days.conn)
    assert pair_history(days.conn, "USA", "CHN") == pair_history(days.conn, "CHN", "USA") == [
        {"day": "2026-12-20", "conflicts": 2, "cooperation": 0, "goldstein": -6.0, "full": True},
        {"day": "2026-12-21", "conflicts": None, "cooperation": None, "goldstein": None, "full": False},
        {"day": "2026-12-22", "conflicts": 0, "cooperation": 1, "goldstein": 4.0, "full": False},
    ]


def test_old_summaries_are_removed_after_400_days(days):
    days.add(2, 1)
    roll_up(days.conn)
    assert prune_daily(days.conn, NOW + timedelta(days=397)) == 0
    assert prune_daily(days.conn, NOW + timedelta(days=399)) > 0
    assert dump(days.conn) == []


def test_files_that_never_came_do_not_make_a_day_full(days):
    for back in range(1, 9):
        for i in range(96):
            at = NOW - timedelta(days=back) + timedelta(minutes=15 * i)
            give_up(days.conn, at.strftime("%Y%m%d%H%M%S"))
    assert days.close()["days"] == 0


def test_days_from_months_ago_do_not_say_what_is_normal_now(days):
    for back in range(200, 212):
        days.add(back, 5)
    assert days.close()["ready"] is False
