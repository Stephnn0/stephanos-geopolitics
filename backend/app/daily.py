"""Daily summaries kept after raw events are pruned, and what they say about 'normal'."""

from __future__ import annotations

import sqlite3
from collections import Counter
from datetime import UTC, date, datetime, timedelta
from statistics import median

from app.countries import country_info
from app.db import country_scores, window_start
from app.evidence import outlet

KEEP_DAYS = 400
FULL_DAY = 90  # of 96 files; a day with fewer is not used to say what is normal
MIN_DAYS = 7
MAX_DAYS = 28  # "normal" means the last four weeks, not last year
MIN_CONFLICTS = 10
MIN_DEVIATION = 3


def roll_up(conn: sqlite3.Connection) -> None:
    """Summarise every day that has gained files since it was last summarised.

    Pruning only ever lowers a day's file count, so a full summary is never replaced by a
    partial one.
    """
    changed = conn.execute(
        """SELECT f.day, f.files FROM (
               SELECT substr(stamp, 1, 4) || '-' || substr(stamp, 5, 2) || '-' || substr(stamp, 7, 2)
                      AS day, COUNT(*) AS files
               FROM files WHERE NOT missing GROUP BY day
           ) f LEFT JOIN daily_coverage d USING (day) WHERE f.files > COALESCE(d.files, 0)"""
    ).fetchall()
    for day, files in changed:
        span = (day, (date.fromisoformat(day) + timedelta(days=1)).isoformat())
        with conn:
            conn.execute("DELETE FROM daily_country WHERE day = ?", (day,))
            conn.execute("DELETE FROM daily_pair WHERE day = ?", (day,))
            conn.execute(
                """INSERT INTO daily_country SELECT ?1, iso3, SUM(n), SUM(conflicts) FROM totals
                   WHERE added_at >= ?1 AND added_at < ?2 GROUP BY iso3""",
                span,
            )
            conn.execute(
                """INSERT INTO daily_pair
                   SELECT ?1, MIN(actor1_iso3, actor2_iso3) AS a, MAX(actor1_iso3, actor2_iso3) AS b,
                          COUNT(*), SUM(quad_class IN (3, 4)), SUM(quad_class IN (1, 2)), SUM(goldstein)
                   FROM events WHERE added_at >= ?1 AND added_at < ?2 AND actor1_iso3 <> actor2_iso3
                   GROUP BY a, b""",
                span,
            )
            _count_outlets(conn, day)
            conn.execute("INSERT OR REPLACE INTO daily_coverage VALUES (?, ?)", (day, files))
    uncounted = conn.execute(  # days summarised before websites were counted
        "SELECT DISTINCT substr(added_at, 1, 10) FROM totals EXCEPT SELECT day FROM daily_outlet"
    ).fetchall()
    for (day,) in uncounted:
        with conn:
            _count_outlets(conn, day)


def _count_outlets(conn: sqlite3.Connection, day: str) -> None:
    """Articles per website on one day. An article behind several events counts once."""
    end = (date.fromisoformat(day) + timedelta(days=1)).isoformat()
    urls = conn.execute("SELECT DISTINCT url FROM events WHERE added_at >= ? AND added_at < ?", (day, end))
    counts = Counter(outlet(r[0]) for r in urls)
    conn.execute("DELETE FROM daily_outlet WHERE day = ?", (day,))
    conn.executemany("INSERT INTO daily_outlet VALUES (?, ?, ?)", [(day, d, n) for d, n in counts.items()])


def prune_daily(conn: sqlite3.Connection, now: datetime, days: int = KEEP_DAYS) -> int:
    """Delete summaries of days more than `days` before `now`; returns how many days."""
    cutoff = (now.astimezone(UTC) - timedelta(days=days)).date().isoformat()
    with conn:
        conn.execute("DELETE FROM daily_country WHERE day < ?", (cutoff,))
        conn.execute("DELETE FROM daily_pair WHERE day < ?", (cutoff,))
        conn.execute("DELETE FROM daily_outlet WHERE day < ?", (cutoff,))
        conn.execute("DELETE FROM daily_reporter WHERE day < ?", (cutoff,))
        conn.execute("DELETE FROM daily_person WHERE day < ?", (cutoff,))
        return conn.execute("DELETE FROM daily_coverage WHERE day < ?", (cutoff,)).rowcount


def unusual(conn: sqlite3.Connection) -> dict:
    """Countries whose conflict news in the last 24 hours is far above their own normal day."""
    before = window_start(conn, "24h").date()  # that day itself is partly in the window
    full = [r["day"] for r in conn.execute(
        "SELECT day FROM daily_coverage WHERE files >= ? AND day < ? AND day >= ?",
        (FULL_DAY, before.isoformat(), (before - timedelta(days=MAX_DAYS)).isoformat()),
    )]
    result = {"ready": len(full) >= MIN_DAYS, "days": len(full), "needed": MIN_DAYS, "countries": []}
    if not result["ready"]:
        return result
    history: dict[str, list[int]] = {}
    for r in conn.execute(
        f"SELECT iso3, conflicts FROM daily_country WHERE day IN ({', '.join('?' * len(full))})", full
    ):
        history.setdefault(r["iso3"], []).append(r["conflicts"])
    for iso3, now in country_scores(conn, "24h").items():
        if now["conflicts"] < MIN_CONFLICTS:
            continue
        past = history.get(iso3, [])
        past += [0] * (len(full) - len(past))  # a full day without the country is a real zero
        normal = median(past)
        spread = 1.4826 * median(abs(p - normal) for p in past)
        if (now["conflicts"] - normal) / max(spread, normal**0.5, 1) < MIN_DEVIATION:
            continue
        info = country_info(iso3)
        result["countries"].append({
            **{k: info[k] for k in ("iso3", "iso2", "name")},
            "conflicts": now["conflicts"],
            "normal": normal,
            "times": round(now["conflicts"] / normal, 1) if normal else None,
        })
    result["countries"].sort(key=lambda c: (-(c["times"] or float("inf")), -c["conflicts"]))
    return result


def pair_history(conn: sqlite3.Connection, a: str, b: str) -> list[dict]:
    """Day by day between two countries. A day without data is None, never zero."""
    a, b = sorted((a, b))
    files = {r["day"]: r["files"] for r in conn.execute("SELECT day, files FROM daily_coverage")}
    if not files:
        return []
    found = {r["day"]: r for r in conn.execute(
        "SELECT * FROM daily_pair WHERE a = ? AND b = ?", (a, b)
    )}
    first, last = date.fromisoformat(min(files)), date.fromisoformat(max(files))
    days = []
    for i in range((last - first).days + 1):
        day = (first + timedelta(days=i)).isoformat()
        row, known = found.get(day), day in files
        days.append({
            "day": day,
            "conflicts": row["conflicts"] if row else 0 if known else None,
            "cooperation": row["cooperation"] if row else 0 if known else None,
            "goldstein": round(row["goldstein_sum"] / row["n"], 1) if row else None,
            "full": files.get(day, 0) >= FULL_DAY,
        })
    return days
