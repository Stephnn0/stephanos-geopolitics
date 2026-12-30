"""Conflict forecasts from VIEWS (Uppsala University and PRIO)."""

import json
import re
from datetime import timedelta

from app.countries import all_countries
from app.datasets import Dataset

RUN = re.compile(r"fatalities(\d{3})_(\d{4})_(\d{2})_t(\d{2})")


def latest_run(body: bytes) -> str:
    """The newest monthly run, and of that month the newest model and take."""
    found = [m for m in map(RUN.fullmatch, json.loads(body)["runs"]) if m]
    if not found:
        raise ValueError("VIEWS lists no forecast run")
    return max(found, key=lambda m: (m[2], m[3], m[1], m[4]))[0]


def parse_views(bodies: list[bytes]) -> dict[str, list[dict]]:
    """ISO alpha-3 -> forecast per month, earliest first. Chance is 0 to 1."""
    reply = json.loads(bodies[0])
    if reply["page_count"] != 1 or not reply["data"]:
        raise ValueError(f"VIEWS sent {len(reply['data'])} rows on {reply['page_count']} pages")
    known = all_countries()
    found: dict[str, list[dict]] = {}
    for r in sorted(reply["data"], key=lambda r: (r["year"], r["month"])):
        if r["isoab"] in known:
            found.setdefault(r["isoab"], []).append({
                "month": f"{r['year']}-{r['month']:02}",
                "deaths": round(r["main_mean"], 1),
                "chance": r["main_dich"],
            })
    return found


API = "https://api.viewsforecasting.org/"
FORECASTS = Dataset(
    "views",
    (API,),
    parse_views,
    timedelta(days=1),
    follow=lambda bodies: (f"{API}{latest_run(bodies[0])}/cm/sb?pagesize=7000",),
)
