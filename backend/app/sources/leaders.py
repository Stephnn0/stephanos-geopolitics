"""Who runs a country now. Two sources, both imperfect, so the newer one wins.

Wikidata is quick to record a new president, but often forgets that a minister left. The CIA's
World Leaders directory lists whole cabinets with a date, but can be a year or two behind.
"""

from __future__ import annotations

import json
import re
import unicodedata
from difflib import SequenceMatcher
from datetime import UTC, date, datetime, timedelta
from urllib.parse import urlencode

from app.countries import all_countries
from app.datasets import Dataset

MOST = 5
TOO_OLD = timedelta(days=3 * 365)  # a cabinet list from before this is history
SPARQL = "https://query.wikidata.org/sparql?"
LABELS = 'SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }'

HEADS_QUERY = f"""SELECT ?iso ?role ?person ?personLabel ?start ?partyLabel ?pstart WHERE {{
  VALUES (?p ?ps ?role) {{ (p:P35 ps:P35 "state") (p:P6 ps:P6 "government") }}
  ?c wdt:P298 ?iso ; ?p ?s . ?s ?ps ?person ; a wikibase:BestRank .
  ?person wdt:P31 wd:Q5 .
  FILTER NOT EXISTS {{ ?s pq:P582 ?end }}
  FILTER NOT EXISTS {{ ?person wdt:P570 ?dead }}
  OPTIONAL {{ ?s pq:P580 ?start }}
  OPTIONAL {{ ?person p:P102 ?m . ?m ps:P102 ?party . FILTER NOT EXISTS {{ ?m pq:P582 ?left }}
    OPTIONAL {{ ?m pq:P580 ?pstart }} }}
  {LABELS} }}"""


def _minister_query(position: str) -> str:
    return f"""SELECT DISTINCT ?iso ?person ?personLabel ?start ?end ?next ?dead ?pos ?posLabel WHERE {{
  {position}
  ?pos wdt:P1001 ?c . ?c wdt:P298 ?iso .
  ?person p:P39 ?s . ?s ps:P39 ?pos ; pq:P580 ?start .
  FILTER(?start > "2015-01-01T00:00:00Z"^^xsd:dateTime)
  MINUS {{ ?s wikibase:rank wikibase:DeprecatedRank }}
  OPTIONAL {{ ?s pq:P582 ?end }} OPTIONAL {{ ?s pq:P1366 ?next }} OPTIONAL {{ ?person wdt:P570 ?dead }}
  {LABELS} }}"""


# Most senior first. The titles are the CIA's; the positions are Wikidata's.
_CHIEF = r"(?:minister|secretary|sec\.|chief)\b.*?"
POSTS = [
    ("deputy", r"^(first |permanent )?(vice president|deputy (president|prime min|premier))", "VALUES ?pos { wd:Q11699 }"),  # US only
    ("foreign", _CHIEF + r"\b(foreign|external)\b(?! (and )?(trade|economic|invest))", "?pos wdt:P279* wd:Q7330070 ."),
    ("defence", _CHIEF + r"(?<!civil )\bdefen[cs]e\b(?! (industr|person))", "?pos wdt:P279* wd:Q2518691 ."),
    ("finance", _CHIEF + r"(\b(finances?|treasury)\b|(?<!digital )\beconomy\b)|exchequer", "?pos wdt:P279* wd:Q7614320 ."),
    ("interior", _CHIEF + r"\b(interior|internal affairs|home (affairs|dept))\b|^home secretary", "?pos wdt:P279* wd:Q17578116 ."),
]
KINDS = [kind for kind, _, _ in POSTS]
JUNIOR = re.compile(r"^(minister of state|deputy min|minister[- ]delegate|assistant)\b", re.I)
STATE = re.compile(r"^(president(\s*\(acting\)|,? .*(republic|confederation|presidency council))?$|(king|queen|emir|amir|sultan|supreme leader|prince|grand duke|pope|chairman)\b)", re.I)
GOVERNMENT = re.compile(r"^(prime minister|premier|chancellor|taoiseach|president of the government)\b", re.I)


def _rows(body: bytes) -> list[dict[str, str]]:
    rows = [{k: v["value"] for k, v in r.items()} for r in json.loads(body)["results"]["bindings"]]
    return [r for r in rows if r["iso"] in all_countries()]


def _person(r: dict[str, str]) -> dict:
    return {"name": r["personLabel"], "since": r.get("start", "")[:10] or None, "id": r["person"].rsplit("/", 1)[-1]}


def parse_heads(bodies: list[bytes]) -> dict[str, dict[str, dict]]:
    """iso3 -> {"state" | "government": {name, party, since, id}}, newest statement and party."""
    found: dict[str, dict[str, dict]] = {}
    parties: dict[tuple, dict[str, set]] = {}  # (country, role, person) -> joining date -> names
    for r in sorted(_rows(bodies[0]), key=lambda r: r.get("start", "")):
        found.setdefault(r["iso"], {})[r["role"]] = _person(r)
        if "partyLabel" in r:
            by_date = parties.setdefault((r["iso"], r["role"], r["person"].rsplit("/", 1)[-1]), {})
            by_date.setdefault(r.get("pstart", ""), set()).add(r["partyLabel"])
    if not found:
        raise ValueError("Wikidata sent no leaders")
    # Known to be wrong at the source. Ignored as soon as Wikidata has anyone newer.
    premier = found.get("SAU", {}).get("government")
    if premier and (premier["since"] or "") < "2022-09-27":
        found["SAU"]["government"] = {"name": "Mohammed bin Salman", "since": "2022-09-27", "id": "Q6892571"}
    for iso3, roles in found.items():
        for role, person in roles.items():
            by_date = parties.get((iso3, role, person["id"]))
            person["party"] = " and ".join(sorted(by_date[max(by_date)])) if by_date else None
    return found


def parse_ministers(bodies: list[bytes]) -> dict[str, list[dict]]:
    """iso3 -> current holders of the POSTS. A post whose newest holder has left counts as empty."""
    found: dict[str, list[dict]] = {}
    for kind, body in zip(KINDS, bodies, strict=True):
        newest: dict[tuple[str, str], dict] = {}
        for r in sorted(_rows(body), key=lambda r: r["start"]):
            newest[r["iso"], r["pos"]] = r
        for (iso3, _), r in newest.items():
            if not {"end", "next", "dead"} & r.keys():
                found.setdefault(iso3, []).append(_person(r) | {"kind": kind, "office": r["posLabel"]})
    return found


SHORT = {
    "Min": "Minister", "Pres": "President", "Dep": "Deputy", "Sec": "Secretary", "Gen": "General",
    "Intl": "International", "Del": "Delegate", "Govt": "Government", "Dir": "Director",
}


def _office(title: str) -> str:
    text = re.sub(rf"\b({'|'.join(SHORT)})\.", lambda m: SHORT[m[1]], title)
    return " ".join(text.replace("&", "and").split())


def _name(name: str) -> str:
    """The directory writes family names in capitals."""
    def plain(m: re.Match) -> str:
        return m[0].capitalize() if m[0].isupper() and not re.fullmatch(r"[IVX]+", m[0]) else m[0]

    return re.sub(r"[^\W\d_]{2,}", plain, " ".join(name.split()).strip(" ,"))


def parse_cabinet(bodies: list[bytes]) -> dict:
    page = json.loads(bodies[0])["result"]["data"]["page"]
    leaders = []
    for person in page["leaders"]:
        acting = "(acting)" in person["name"].lower()
        name = _name(re.sub(r"\(.*?\)", "", person["name"]))
        if name:
            leaders.append({"office": _office(person["title"]) + (" (acting)" if acting else ""), "name": name})
    return {"as_of": page["date_updated"][:10], "leaders": leaders}


def _words(name: str) -> set[str]:
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return {w for w in re.findall(r"[a-z]+", plain) if len(w) > 2}


def _alike(a: str, b: str) -> bool:
    """A word in common, allowing for two ways of spelling it: Koretskyi and Koretskyy."""
    return any(SequenceMatcher(None, x, y).ratio() >= 0.8 for x in _words(a) for y in _words(b))


def _holder(cabinet: dict, title: re.Pattern) -> dict | None:
    return next((p for p in cabinet["leaders"] if title.match(p["office"])), None)


def _find(cabinet: dict, title: str) -> dict | None:
    """The holder of a post. The shortest title is the plainest: "Minister of Finance"."""
    fits = [p for p in cabinet["leaders"] if re.search(title, p["office"], re.I) and not JUNIOR.search(p["office"])]
    return min(fits, key=lambda p: ("financ" not in p["office"].lower() and "econom" in p["office"].lower(), len(p["office"])), default=None)


def pick(
    heads: dict[str, dict], cabinet: dict | None, ministers: list[dict], presidential: bool = False, today: date | None = None
) -> list[dict]:
    """Up to five people: heads of state and government, then the most senior posts."""
    today = today or datetime.now(UTC).date()
    people: list[dict] = []

    def add(name: str, office: str, since=None, party=None, id=None, as_of=None) -> None:
        if len(people) < MOST and not any(_words(name) <= _words(p["name"]) for p in people):
            source = "CIA World Leaders" if as_of else "Wikidata"
            people.append({"name": name, "office": office, "since": since, "party": party, "id": id,
                           "source": source, "as_of": as_of})

    def listed(person: dict) -> bool:
        return any(_alike(person["name"], p["name"]) for p in cabinet["leaders"])

    old = cabinet and date.fromisoformat(cabinet["as_of"]) < today - TOO_OLD

    def left(role: str, person: dict) -> bool:
        """A directory newer than their first day does not list them. It can leave out a king."""
        if not cabinet or (old if person["since"] is None else cabinet["as_of"] <= person["since"]):
            return False
        if holder := _holder(cabinet, STATE if role == "state" else GOVERNMENT):
            return not _alike(person["name"], holder["name"])
        return role == "government" and not listed(person)

    current = {r: p for r, p in heads.items() if not left(r, p)}
    state, government = current.get("state"), current.get("government")
    if presidential and state and government and (government["since"] or "") < (state["since"] or ""):
        government = None  # the president before this one, not a prime minister
    began = ((government or state or {}).get("since")) or ""  # when the present government did
    if cabinet and (old or cabinet["as_of"] < began):
        cabinet = None

    same = state and government and state["name"] == government["name"]
    for person, label, title in ((state, "Head of state", STATE), (government, "Head of government", GOVERNMENT)):
        if person:
            add(person["name"], f"{label} and government" if same else label, person["since"], person["party"], person["id"])
        elif cabinet and (p := _holder(cabinet, title)):
            add(p["name"], p["office"], as_of=cabinet["as_of"])

    for kind, title, _ in POSTS:
        by_cia = _find(cabinet, title) if cabinet else None
        by_wiki = max((m for m in ministers if m["kind"] == kind and (m["since"] or "") >= began), key=lambda m: m["since"], default=None)
        if by_wiki and (not by_cia or by_wiki["since"] > cabinet["as_of"]):
            add(by_wiki["name"], by_wiki["office"], by_wiki["since"], id=by_wiki["id"])
        elif by_cia:
            add(by_cia["name"], by_cia["office"], as_of=cabinet["as_of"])
    return people


def _wikidata(query: str) -> str:
    return SPARQL + urlencode({"query": query, "format": "json"})


HEADS = Dataset("wikidata:heads:2", (_wikidata(HEADS_QUERY),), parse_heads, timedelta(days=1))
MINISTERS = Dataset(
    "wikidata:ministers:1", tuple(_wikidata(_minister_query(q)) for _, _, q in POSTS), parse_ministers, timedelta(days=1)
)


def cabinet_of(page: str) -> Dataset:
    url = f"https://www.cia.gov/resources/world-leaders/page-data/foreign-governments/{page}/page-data.json"
    return Dataset(f"cabinet:{page}:1", (url,), parse_cabinet, timedelta(days=7))
