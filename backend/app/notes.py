"""What the person using the app writes. Nothing here is ever deleted automatically."""

from __future__ import annotations

import sqlite3
from datetime import datetime
from typing import Literal

from app.countries import country_info
from app.daily import unusual
from app.db import country_scores, iso_utc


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
            **{k: country_info(r["iso3"])[k] for k in ("iso3", "iso2", "name")},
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
            "INSERT INTO signposts (iso3, metric, threshold, created_at) VALUES (?, ?, ?, ?)",
            (iso3, metric, threshold, iso_utc(now)),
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
