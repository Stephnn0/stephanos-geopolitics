"""The best known technology companies of each country, from Wikidata (CC0).

Writes app/data/companies.json. Run with `make companies` (needs network).
`python -m scripts.build_companies FOLDER` keeps the answers in FOLDER, and uses those already there.
"""

from __future__ import annotations

import json
import math
import sys
import tempfile
from collections import defaultdict
from pathlib import Path

import httpx

from app.countries import all_countries
from app.stored import DATA, domain_of
from scripts.wikidata import answers

MOST = 15
OF_ONE_FIELD = 4  # so that a country of game studios shows its other companies too
# Field -> the industries (P452) and kinds of company (P31) it stands for on Wikidata. The first that fits is shown.
FIELDS = {
    "Chips": ["Q2986369", "Q3271857"],
    "AI": ["Q11660"],
    "Aerospace": ["Q3477363", "Q936518"],
    "Games": ["Q941594", "Q210167", "Q1137109"],
    "Online shopping": ["Q484847"],
    "Software": ["Q880371", "Q638608", "Q7397", "Q1058914"],
    "Internet": ["Q75", "Q3220391", "Q202833"],
    "Electronics": ["Q5358497", "Q11650", "Q581105", "Q3966", "Q1067601"],
    "IT services": ["Q11661", "Q1540863", "Q29585678"],
    "Telecoms": ["Q2401742", "Q2401749", "Q56598901"],
    "Technology": ["Q11016", "Q18388277"],
}
NOT_TECH = "wd:Q1254874 wd:Q2001305 wd:Q375336 wd:Q1762059 wd:Q15265344 wd:Q1616075 wd:Q7889 wd:Q9135"  # broadcasters, studios, games
# Corrected by hand: not really technology, no company, or listed first under another country.
DROP = {"Cartoon Network", "Carrefour", "Lotte", "Leica Camera", "Märklin", "Taurus", "NBC", "TV Tokyo", "Studio Ghibli", "Reuters", "Kaufland", "Gamescom", "MediaMarkt", "Myspace", "REWE Group", "Leroy Merlin", "Aarogya Setu", "Trendalyzer"}
HOME = {"Uber": "USA"}
FIELD = {
    "Apple Inc.": "Electronics", "Sony": "Electronics", "Toshiba": "Electronics", "Robert Bosch": "Electronics", "Sharp Corporation": "Electronics",
    "Panasonic Holdings Corporation": "Electronics", "Google": "Internet", "Alphabet Inc.": "Internet", "Meta Platforms": "Internet", "Adobe": "Software",
}
ISO = 'OPTIONAL { ?k wdt:P298 ?code } BIND(IF(?k = wd:Q55, "NLD", ?code) AS ?iso) FILTER(BOUND(?iso))'


def _which(path: str) -> str:
    kinds = " ".join(f"wd:{q}" for ids in FIELDS.values() for q in ids)
    return f"""hint:Query hint:optimizer "None". VALUES ?f {{ {kinds} }} ?c wdt:{path} ?f. ?c wikibase:sitelinks ?s. FILTER(?s > 4)
      FILTER NOT EXISTS {{ ?c wdt:P576 [] }} FILTER NOT EXISTS {{ VALUES ?no {{ {NOT_TECH} }} ?c wdt:P31 ?no }}"""


QUERIES = {
    f"{name}-{path}": query.replace("WHICH", _which(path)) for path in ("P452", "P31") for name, query in {
        "main": f"""SELECT DISTINCT ?c ?n ?iso ?s ?f ?site ?born WHERE {{ WHICH ?c wdt:P17 ?k. {ISO}
            ?c rdfs:label ?n. FILTER(lang(?n) = "en") OPTIONAL {{ ?c wdt:P856 ?site }} OPTIONAL {{ ?c wdt:P571 ?born }} }}""",
        "revenue": """SELECT DISTINCT ?c ?v ?cur ?d WHERE { WHICH ?c p:P2139 ?r. ?r psv:P2139 ?q; pq:P585 ?d.
            ?q wikibase:quantityAmount ?v; wikibase:quantityUnit ?u. ?u wdt:P498 ?cur. }""",
        "staff": "SELECT DISTINCT ?c ?v ?d WHERE { WHICH ?c p:P1128 ?r. ?r ps:P1128 ?v; pq:P585 ?d. }",
    }.items()
}
# Currency -> where the World Bank lists its yearly rate against the US dollar.
RATES = {
    "EUR": "EMU", "JPY": "JPN", "KRW": "KOR", "CNY": "CHN", "GBP": "GBR", "INR": "IND", "CHF": "CHE", "SEK": "SWE", "DKK": "DNK",
    "NOK": "NOR", "PLN": "POL", "BRL": "BRA", "CAD": "CAN", "AUD": "AUS", "CZK": "CZE", "HUF": "HUN", "ILS": "ISR", "TRY": "TUR",
    "RUB": "RUS", "ZAR": "ZAF", "MXN": "MEX", "IDR": "IDN", "THB": "THA", "MYR": "MYS", "SGD": "SGP", "HKD": "HKG", "NZD": "NZL",
    "PHP": "PHL", "VND": "VNM", "SAR": "SAU", "AED": "ARE", "KES": "KEN", "NGN": "NGA", "EGP": "EGY", "UAH": "UKR", "RON": "ROU",
}
RATE_URL = "https://api.worldbank.org/v2/country/{}/indicator/PA.NUS.FCRF?format=json&per_page=2000&date=2010:2030"
SMALLEST = 1_000_000  # a revenue under this is a typing mistake, such as millions left out
RECENT = 2015


def dollars(value: float, currency: str, year: int, rates: dict[str, dict[int, float]]) -> float | None:
    """At the average rate of that year, or the last one known if it is at most two years older."""
    if currency == "USD":
        return value
    known = {y: r for y, r in rates.get(currency, {}).items() if year - 2 <= y <= year}
    return value / known[max(known)] if known else None


def weight(fame: int, earned: list | None) -> float:
    """In how many Wikipedias it is described, and more for a large business."""
    return fame + (20 * max(0.0, math.log10(earned[0] / 1e8)) if earned else 0)


def newest(rows: list[dict[str, str]]) -> dict[str, dict[str, str]]:
    """The last figure of each company. Wikidata answers "unknown" with an address in place of a date."""
    return {r["c"]: r for r in sorted(rows, key=lambda r: r["d"]) if r["d"][:4].isdigit() and r["d"][:4] >= str(RECENT)}


def build(found: dict[str, list[dict[str, str]]], rates: dict[str, dict[int, float]]) -> dict[str, list[dict]]:
    both = lambda name: found[f"{name}-P452"] + found[f"{name}-P31"]  # noqa: E731
    revenue, staff = newest(both("revenue")), newest(both("staff"))
    order = {q: i for i, ids in enumerate(FIELDS.values()) for q in ids}
    names = list(FIELDS)
    firms: dict[str, dict] = {}
    for r in both("main"):
        field = order[r["f"].rsplit("/", 1)[-1]]
        firm = firms.setdefault(r["c"], {"iso3": r["iso"], "fame": int(r["s"]), "field": field, "name": r["n"], "since": r["born"][:4], "site": r["site"]})
        firm["field"] = min(firm["field"], field)
        firm["since"] = min(filter(None, (firm["since"], r["born"][:4])), default="")
    by_country = defaultdict(list)
    for id_, f in firms.items():
        iso3 = HOME.get(f["name"], f["iso3"])
        if iso3 not in all_countries() or f["name"] in DROP or f["name"].startswith("Internet in "):
            continue
        earned = None
        if (r := revenue.get(id_)) and (value := dollars(float(r["v"]), r["cur"], int(r["d"][:4]), rates)) and value >= SMALLEST:
            earned = [round(value), int(r["d"][:4])]
        people = [int(float(staff[id_]["v"])), int(staff[id_]["d"][:4])] if id_ in staff else None
        since = int(f["since"]) if f["since"].isdigit() else None
        by_country[iso3].append((weight(f["fame"], earned), {
            "name": f["name"], "field": FIELD.get(f["name"], names[f["field"]]), "since": since, "domain": domain_of(f["site"]) if f["site"] else None,
            "revenue": earned, "staff": people,
        }))
    return {c: _varied(sorted(rows, key=lambda r: (-r[0], r[1]["name"]))) for c, rows in sorted(by_country.items())}


def _varied(rows: list[tuple[float, dict]]) -> list[dict]:
    chosen: list[dict] = []
    for _, firm in rows:
        if len(chosen) < MOST and sum(c["field"] == firm["field"] for c in chosen) < OF_ONE_FIELD:
            chosen.append(firm)
    return chosen


def exchange_rates(folder: Path) -> dict[str, dict[int, float]]:
    path = folder / "rates.json"
    if not path.exists():
        path.write_bytes(httpx.get(RATE_URL.format(";".join(RATES.values())), timeout=60).raise_for_status().content)
    place = {iso3: currency for currency, iso3 in RATES.items()}
    rates = defaultdict(dict)
    for r in json.loads(path.read_text(encoding="utf-8"))[1]:
        if r["value"] and r["countryiso3code"] in place:
            rates[place[r["countryiso3code"]]][int(r["date"])] = r["value"]
    return rates


def main(folder: Path) -> None:
    companies = build(answers(QUERIES, folder), exchange_rates(folder))
    (DATA / "companies.json").write_text(json.dumps(companies, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(companies), "countries,", sum(map(len, companies.values())), "companies")


if __name__ == "__main__":
    if len(sys.argv) > 1:
        main(Path(sys.argv[1]))
    else:
        with tempfile.TemporaryDirectory() as temporary:
            main(Path(temporary))
