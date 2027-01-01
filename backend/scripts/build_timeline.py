"""The main events in the history of each country, from Wikidata (CC0), and its founding from the World Factbook.

Writes app/data/timeline.json. Run with `make timeline` (needs network).
`python -m scripts.build_timeline FOLDER` keeps the answers in FOLDER, and uses those already there.
"""

from __future__ import annotations

import json
import re
import sys
import tempfile
from collections import defaultdict
from pathlib import Path

from app.countries import all_countries
from app.factbook import about
from app.stored import DATA
from scripts.build_resources import SHAPES, Finder
from scripts.wikidata import answers, point

MOST = 40
# Name of the question -> (kind shown, class on Wikidata, in how many Wikipedias it must be described).
CLASSES = {
    "worldwar": ("war", "Q103495", 7), "war": ("war", "Q198", 7), "civilwar": ("war", "Q8465", 7), "indepwar": ("war", "Q21994376", 7),
    "battle": ("war", "Q178561", 22), "siege": ("war", "Q188055", 20), "conflict": ("war", "Q180684", 7), "invasion": ("war", "Q467011", 7),
    "operation": ("war", "Q645883", 15), "revolution": ("change", "Q10931", 7), "coup": ("change", "Q45382", 7),
    "rebellion": ("change", "Q124734", 7), "uprising": ("change", "Q1323212", 7), "protest": ("change", "Q273120", 7),
    "referendum": ("change", "Q43109", 7), "constitution": ("change", "Q7755", 7), "independence": ("change", "Q1464916", 7),
    "annex": ("change", "Q194465", 7), "crisis": ("change", "Q3002772", 7), "treaty": ("treaty", "Q131569", 25), "peace": ("treaty", "Q625298", 12),
    "terror": ("attack", "Q2223653", 7), "massacre": ("attack", "Q3199915", 7), "assassination": ("attack", "Q3882219", 7),
    "genocide": ("attack", "Q41397", 7), "bombing": ("attack", "Q891854", 7), "deport": ("attack", "Q379693", 7),
    "quake": ("disaster", "Q7944", 12), "famine": ("disaster", "Q168247", 7), "disaster": ("disaster", "Q3839081", 7),
    "aircrash": ("disaster", "Q744913", 30), "floods": ("disaster", "Q8068", 7), "eruption": ("disaster", "Q7692360", 7), "fire": ("disaster", "Q168983", 7),
    "proxywar": ("war", "Q864113", 7), "hijacking": ("attack", "Q898712", 20), "nuclear": ("disaster", "Q15725976", 7),
}
# Too important to miss, but of no class above: Hiroshima and Nagasaki, the end of the Soviet Union, Chernobyl, the Cold War.
BY_HAND = {"more-war": ("war", ["Q488", "Q8683"]), "more-change": ("change", ["Q5167679"]), "more-disaster": ("disaster", ["Q486"])}
# Countries that Wikidata leaves out, because it names the state of that time.
ALSO = {
    "Q488": "JPN", "Q486": "UKR BLR", "Q8683": "USA RUS DEU", "Q8729": "RUS",
    "Q5167679": "RUS UKR BLR KAZ UZB TKM KGZ TJK ARM AZE GEO MDA EST LVA LTU",
}
KIND = {name: kind for name, (kind, *_) in (CLASSES | BY_HAND).items()}


def _question(which: str, least: int = 0) -> str:
    return f"""SELECT DISTINCT ?i ?n ?iso ?d ?e ?s ?at ?p WHERE {{ hint:Query hint:optimizer "None". {which} ?i wikibase:sitelinks ?s.
      FILTER(?s >= {least}) OPTIONAL {{ ?i wdt:P17|wdt:P710|wdt:P1891 ?k. ?k wdt:P298 ?iso. }} OPTIONAL {{ ?i wdt:P585 ?d0 }} OPTIONAL {{ ?i wdt:P580 ?d1 }}
      OPTIONAL {{ ?i wdt:P582 ?e }} BIND(COALESCE(?d1, ?d0) AS ?d) FILTER(BOUND(?d)) OPTIONAL {{ ?i wdt:P625 ?at }}
      ?i rdfs:label ?n. FILTER(lang(?n) = "en") OPTIONAL {{ ?i schema:description ?p. FILTER(lang(?p) = "en") }} }}"""


QUERIES = {
    **{name: _question(f"?i wdt:P31 wd:{cls}.", least) for name, (_, cls, least) in CLASSES.items()},
    **{name: _question(f"VALUES ?i {{ {' '.join(f'wd:{i}' for i in ids)} }}") for name, (_, ids) in BY_HAND.items()},
}
MONTHS = "January February March April May June July August September October November December".split()
_FOUNDED = re.compile(r"(?:(\d{1,2}) )?(?:(" + "|".join(MONTHS) + r") )?(\d{3,4})( BC)? \(([^()]+)\)")
SPLIT = 0.45  # how fast an event shared by many countries loses weight in each


def day(text: str) -> str | None:
    """A date as year, or year-month-day. Wikidata writes 1 January when it only knows the year."""
    m = re.match(r"(-?)(\d{4,})-(\d\d)-(\d\d)", text)
    if not m or m[1]:
        return None
    return m[2] if (m[3], m[4]) == ("01", "01") else f"{m[2]}-{m[3]}-{m[4]}"


def founding(text: str) -> list[dict]:
    """"4 July 1776 (declared independence from Great Britain)" as an event."""
    events = []
    for d, month, year, bc, what in _FOUNDED.findall(text):
        if not bc:
            date = f"{int(year):04}" + (f"-{MONTHS.index(month) + 1:02}-{int(d):02}" if month and d else "")
            name = what.strip()
            name = f"Independence {name}" if re.match(r"(from|by) ", name) else name
            events.append({"name": name[0].upper() + name[1:], "kind": "founding", "start": date, "end": None, "about": None, "fame": 60})
    return events


def build(found: dict[str, list[dict[str, str]]], finder: Finder) -> dict[str, list[dict]]:
    events: dict[str, dict] = {}
    where: dict[str, set[str]] = defaultdict(set)
    for name, rows in found.items():
        for r in rows:
            start, end = day(r["d"]), day(r["e"] or "")
            if not start:
                continue
            iso3 = r["iso"] or (finder.at(*at) if (at := point(r["at"])) else None)
            if iso3 in all_countries():
                where[r["i"]].add(iso3)
            known = events.setdefault(r["i"], {"name": r["n"][0].upper() + r["n"][1:], "kind": KIND[name], "start": start, "end": None,
                                               "about": r["p"] or None, "fame": int(r["s"])})
            known["start"] = min(known["start"], start)
            if end and end[:4] > known["start"][:4]:
                known["end"] = max(known["end"] or "", end)
    for id_ in events:
        where[id_].update(ALSO.get(id_.rsplit("/", 1)[-1], "").split())
    by_country = defaultdict(list)
    for id_, countries in where.items():
        for iso3 in countries:
            by_country[iso3].append((events[id_]["fame"] / len(countries) ** SPLIT, events[id_]))
    result = {}
    for iso3 in all_countries():
        best = [e for _, e in sorted(by_country[iso3], key=lambda x: (-x[0], x[1]["start"]))[:MOST]]
        first = founding((about(iso3) or {}).get("founded") or "")
        if best or first:
            result[iso3] = sorted(best + first, key=lambda e: e["start"])
    return dict(sorted(result.items()))


def main(folder: Path) -> None:
    timeline = build(answers(QUERIES, folder), Finder(json.loads(SHAPES.read_text())["features"]))
    (DATA / "timeline.json").write_text(json.dumps(timeline, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(timeline), "countries,", sum(map(len, timeline.values())), "events")


if __name__ == "__main__":
    if len(sys.argv) > 1:
        main(Path(sys.argv[1]))
    else:
        with tempfile.TemporaryDirectory() as temporary:
            main(Path(temporary))
