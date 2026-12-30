"""What the person using the app writes. Nothing here is ever deleted automatically."""

from __future__ import annotations

import json
import sqlite3
from datetime import UTC, datetime, timedelta
from statistics import mean
from typing import Literal

from app.countries import country_info
from app.daily import unusual
from app.db import country_scores, iso_utc

ENOUGH_ANSWERS = 10
BANDS = ((1, 20), (21, 40), (41, 60), (61, 80), (81, 99))  # percent


def _new_id(conn: sqlite3.Connection, table: str, now: datetime) -> int:
    """The time in milliseconds, so an id is never given out again after a delete.

    Otherwise an old tab still showing a deleted note could change the one that took its id.
    """
    highest = conn.execute(f"SELECT COALESCE(MAX(id), 0) FROM {table}").fetchone()[0]
    return max(int(now.timestamp() * 1000), highest + 1)


def watch(conn: sqlite3.Connection, iso3: str, now: datetime) -> None:
    """Add a country to the watchlist."""
    with conn:
        conn.execute("INSERT OR IGNORE INTO watch VALUES (?, ?)", (iso3, iso_utc(now)))


def unwatch(conn: sqlite3.Connection, iso3: str) -> None:
    """Take a country off the watchlist. Its signposts stay."""
    with conn:
        conn.execute("DELETE FROM watch WHERE iso3 = ?", (iso3,))


def watched(conn: sqlite3.Connection) -> list[str]:
    """Watched countries, in the order they were added."""
    return [r["iso3"] for r in conn.execute("SELECT iso3 FROM watch ORDER BY added_at, rowid")]


def signposts(conn: sqlite3.Connection) -> list[dict]:
    """Every rule, newest first. `new` means it came true and has not been looked at."""
    rows = conn.execute("SELECT * FROM signposts ORDER BY id DESC")
    return [
        {
            **_ref(r["iso3"]),
            **{k: r[k] for k in ("id", "metric", "threshold", "created_at", "met_at")},
            "above": bool(r["above"]),
            "new": r["met_at"] is not None and r["seen_at"] is None,
        }
        for r in rows
    ]


def add_signpost(
    conn: sqlite3.Connection, iso3: str, metric: str, threshold: float | None, now: datetime
) -> dict:
    """A rule: tell me when `metric` (score, conflicts or unusual) reaches `threshold`."""
    with conn:
        cursor = conn.execute(
            "INSERT INTO signposts (id, iso3, metric, threshold, created_at) VALUES (?, ?, ?, ?, ?)",
            (_new_id(conn, "signposts", now), iso3, metric, threshold, iso_utc(now)),
        )
    return {"id": cursor.lastrowid}


def check_signposts(conn: sqlite3.Connection, now: datetime) -> list[int]:
    """Mark the rules whose condition has just come true; returns their ids.

    A rule that stays true is reported once. One that cannot be judged now is left as it was.
    """
    rules = conn.execute("SELECT id, iso3, metric, threshold, above FROM signposts").fetchall()
    if not rules:
        return []
    scores = country_scores(conn, "24h")
    news = unusual(conn)
    strange = {c["iso3"] for c in news["countries"]}

    def holds(rule: sqlite3.Row) -> bool | None:
        if rule["metric"] == "unusual":
            return rule["iso3"] in strange if news["ready"] else None
        value = scores.get(rule["iso3"], {"score": None, "conflicts": 0})[rule["metric"]]
        return None if value is None else value >= rule["threshold"]

    fired = []
    with conn:
        for rule in rules:
            now_holds = holds(rule)
            if now_holds is None or now_holds == bool(rule["above"]):
                continue
            conn.execute("UPDATE signposts SET above = ? WHERE id = ?", (now_holds, rule["id"]))
            if now_holds:
                fired.append(rule["id"])
                conn.execute(
                    "UPDATE signposts SET met_at = ?, seen_at = NULL WHERE id = ?",
                    (iso_utc(now), rule["id"]),
                )
    return fired


def mark_seen(conn: sqlite3.Connection, now: datetime) -> None:
    """The person has looked at every rule that came true."""
    with conn:
        conn.execute(
            "UPDATE signposts SET seen_at = ? WHERE met_at IS NOT NULL AND seen_at IS NULL",
            (iso_utc(now),),
        )


def remove(conn: sqlite3.Connection, table: Literal["signposts", "analyses"], id: int) -> bool:
    """Delete one row the person asked to delete. False if there was none."""
    with conn:
        return conn.execute(f"DELETE FROM {table} WHERE id = ?", (id,)).rowcount > 0


def brier(updates: list[tuple[str, int]], outcome: int, resolved_at: str) -> float:
    """Mean squared gap between chance and outcome, each estimate weighed by the time it stood.

    `updates` are (made_at, percent), oldest first. 0 is perfect; always saying 50% scores 0.25.
    """
    times = [datetime.fromisoformat(made_at) for made_at, _ in updates]
    ends = [*times[1:], datetime.fromisoformat(resolved_at)]
    stood = [(end - start).total_seconds() for start, end in zip(times, ends, strict=True)]
    gaps = [(chance / 100 - outcome) ** 2 for _, chance in updates]
    if sum(stood) == 0:  # answered the moment it was written
        return gaps[-1]
    return sum(g * s for g, s in zip(gaps, stood, strict=True)) / sum(stood)


class Closed(Exception):
    """The forecast has its answer, or its due date has passed."""


def add_forecast(
    conn: sqlite3.Connection,
    question: str,
    iso3: str | None,
    due: str,
    chance: int,
    reason: str,
    now: datetime,
) -> int:
    """Write down a question and a first estimate."""
    with conn:
        id = conn.execute(
            "INSERT INTO forecasts (id, question, iso3, due, created_at) VALUES (?, ?, ?, ?, ?)",
            (_new_id(conn, "forecasts", now), question, iso3, due, iso_utc(now)),
        ).lastrowid
        _estimate(conn, id, chance, reason, now)
    return id


def _estimate(conn: sqlite3.Connection, id: int, chance: int, reason: str, now: datetime) -> None:
    conn.execute(
        "INSERT INTO forecast_updates (forecast_id, chance, reason, made_at) VALUES (?, ?, ?, ?)",
        (id, chance, reason, iso_utc(now)),
    )


def forecasts(conn: sqlite3.Connection) -> list[dict]:
    """Every forecast, newest first, with its estimates and, once answered, its score."""
    updates: dict[int, list[dict]] = {}
    for u in conn.execute("SELECT * FROM forecast_updates ORDER BY id"):
        updates.setdefault(u["forecast_id"], []).append(
            {k: u[k] for k in ("chance", "reason", "made_at")}
        )

    def result(row: sqlite3.Row) -> dict:
        if row["outcome"] is None:
            return {"score": None, "final": None}
        # Nothing after the answer was known counts, nor does time after the due date.
        end = min(row["known_at"] or row["resolved_at"], iso_utc(due_end(row["due"])))
        made = [(u["made_at"], u["chance"]) for u in updates[row["id"]]]
        counted = [made[0], *(m for m in made[1:] if m[0] < end)]
        score = brier(counted, row["outcome"], max(end, counted[-1][0]))
        return {"score": round(score, 3), "final": counted[-1][1]}

    return [
        {
            **{k: r[k] for k in ("id", "question", "due", "created_at", "outcome", "resolved_at")},
            "country": _ref(r["iso3"]) if r["iso3"] else None,
            "updates": updates[r["id"]],
            **result(r),
        }
        for r in conn.execute("SELECT * FROM forecasts ORDER BY id DESC")
    ]


def _ref(iso3: str) -> dict:
    return {k: country_info(iso3)[k] for k in ("iso3", "iso2", "name")}


def due_end(due: str) -> datetime:
    """When the due date is over everywhere on Earth."""
    return datetime.fromisoformat(due).replace(tzinfo=UTC) + timedelta(days=1, hours=12)


def update_forecast(conn: sqlite3.Connection, id: int, chance: int, reason: str, now: datetime) -> None:
    """Add a new estimate. Raises LookupError or Closed."""
    if now >= due_end(_open_forecast(conn, id)["due"]):
        raise Closed("the due date has passed")
    with conn:
        _estimate(conn, id, chance, reason, now)


def _open_forecast(conn: sqlite3.Connection, id: int) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM forecasts WHERE id = ?", (id,)).fetchone()
    if row is None:
        raise LookupError("no such forecast")
    if row["outcome"] is not None:
        raise Closed("this forecast has its answer")
    return row


def resolve_forecast(
    conn: sqlite3.Connection, id: int, outcome: int, now: datetime, known_at: datetime | None = None
) -> None:
    """Record what happened. Raises LookupError, or Closed if it has an answer.

    Estimates made from `known_at` on stay visible but do not count.
    """
    _open_forecast(conn, id)
    with conn:
        conn.execute(
            "UPDATE forecasts SET outcome = ?, resolved_at = ?, known_at = ? WHERE id = ?",
            (outcome, iso_utc(now), iso_utc(known_at or now), id),
        )


def delete_forecast(conn: sqlite3.Connection, id: int) -> None:
    """Delete an unanswered forecast. Raises LookupError or Closed."""
    _open_forecast(conn, id)
    with conn:
        conn.execute("DELETE FROM forecast_updates WHERE forecast_id = ?", (id,))
        conn.execute("DELETE FROM forecasts WHERE id = ?", (id,))


def calibration(conn: sqlite3.Connection) -> dict:
    """Of the things given 80%, did about 80% happen? None until there are enough answers."""
    done = [f for f in forecasts(conn) if f["outcome"] is not None]
    result = {
        "resolved": len(done),
        "needed": ENOUGH_ANSWERS,
        "score": round(mean(f["score"] for f in done), 3) if done else None,
        "bands": None,
    }
    if len(done) < ENOUGH_ANSWERS:
        return result
    result["bands"] = []
    for low, high in BANDS:
        group = [f for f in done if low <= f["final"] <= high]
        if group:
            result["bands"].append({
                "from": low,
                "to": high,
                "count": len(group),
                "average_chance": round(mean(f["final"] for f in group)),
                "happened": round(100 * mean(f["outcome"] for f in group)),
            })
    return result


class Outdated(Exception):
    """Someone saved a newer version, such as another tab."""


def analyses(conn: sqlite3.Connection) -> list[dict]:
    """Every saved analysis, last edited first."""
    rows = conn.execute("SELECT * FROM analyses ORDER BY updated_at DESC, id DESC")
    return [{**dict(r), "body": json.loads(r["body"])} for r in rows]


def save_analysis(
    conn: sqlite3.Connection, id: int | None, title: str, body: dict, version: int, now: datetime
) -> int:
    """Create (id None) or replace. `version` is the one being replaced.

    Raises LookupError or Outdated.
    """
    text, at = json.dumps(body), iso_utc(now)
    with conn:
        if id is None:
            return conn.execute(
                "INSERT INTO analyses (id, title, body, version, updated_at) VALUES (?, ?, ?, 1, ?)",
                (_new_id(conn, "analyses", now), title, text, at),
            ).lastrowid
        saved = conn.execute(
            """UPDATE analyses SET title = ?, body = ?, version = version + 1, updated_at = ?
               WHERE id = ? AND version = ?""",
            (title, text, at, id, version),
        )
        if saved.rowcount == 0:
            if conn.execute("SELECT 1 FROM analyses WHERE id = ?", (id,)).fetchone():
                raise Outdated("a newer version was saved in another tab")
            raise LookupError("no such analysis")
    return id
