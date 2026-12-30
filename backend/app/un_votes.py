"""How far apart two countries stand, judged by their votes in the UN General Assembly."""

import csv
from functools import cache
from pathlib import Path

CSV_PATH = Path(__file__).parent / "data" / "un_votes.csv"


@cache
def positions() -> tuple[int, dict[str, float]]:
    """(year, ISO alpha-3 -> position)."""
    with CSV_PATH.open(encoding="utf-8", newline="") as fh:
        rows = list(csv.DictReader(fh))
    return int(rows[0]["year"]), {r["iso3"]: float(r["position"]) for r in rows}


def gap(a: str, b: str) -> dict | None:
    """The distance between two positions, and where b ranks among all countries, closest first."""
    year, votes = positions()
    if a not in votes or b not in votes:
        return None
    distance = abs(votes[a] - votes[b])
    others = [abs(votes[a] - v) for iso3, v in votes.items() if iso3 != a]
    return {
        "year": year,
        "a": votes[a],
        "b": votes[b],
        "gap": round(distance, 2),
        "rank": 1 + sum(d < distance for d in others),
        "of": len(others),
    }
