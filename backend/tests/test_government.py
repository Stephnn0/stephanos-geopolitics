"""How each country is governed, as parts: read from text, then checked in the bundled file."""

import re

import pytest

from app.countries import all_countries
from app.factbook import about
from scripts.government import KINDS, build_government, chosen_by, courts, is_federal, parties, regions

LISTED = {
    "Government type": "federal parliamentary republic",
    "Executive branch/chief of state": "President Ana ROCA (since 1 May 2020)",
    "Executive branch/head of government": "Chancellor Bo LIND (since 6 May 2021)",
    "Executive branch/election/appointment process": "president indirectly elected by both houses of Parliament for a 5-year term; prime minister chosen after popular vote",
    "Legislative branch/legislature name": "Parliament (Parlament)",
    "Legislative branch - lower chamber/chamber name": "House of Freedonia (Haus)",
    "Legislative branch - lower chamber/number of seats": "100 (90 directly elected; 10 appointed)",
    "Legislative branch - lower chamber/most recent election date": "11/3/2024 to 11/5/2024",
    "Legislative branch - lower chamber/parties elected and seats per party": "Blue Party (BP) (40); Red 55; Other (5)",
    "Judicial branch/highest court(s)": "Supreme Court or Oberstes Gericht (consists of 9 judges)",
    "Judicial branch/judge selection and term of office": "judges nominated by the president and confirmed by the Senate",
    "Administrative divisions": "16 states (Lander, singular - Land); Bavaria",
}


def test_build_government_reads_the_parts_and_no_names():
    system = build_government("ZZZ", lambda path: LISTED.get(path, ""))
    assert (system["kind"], system["state"], system["government"]) == ("parliamentary", "President", "Chancellor")
    assert system["chosen_by"] == "parliament" and system["judges_by"] == ["state", "parliament"]
    [house] = system["chambers"]
    assert (house["name"], house["seats"], house["direct"], house["appointed"]) == ("House of Freedonia", 100, 90, 10)
    assert house["elected"] == "2024-11-05"
    assert house["parties"] == [["Red", 55, None], ["Blue Party", 40, "BP"], ["Other", 5, None]]
    assert system["courts"] == [{"name": "Supreme Court", "judges": 9}] and system["regions"] == "16 states"
    assert "ROCA" not in str(system)


def test_build_government_is_none_without_a_government():
    assert build_government("ZZZ", lambda path: "") is None


@pytest.mark.parametrize(("text", "judges"), [
    ("Court (consists of the chief justice and 8 judges)", 9),
    ("Court (consists of a chief justice and 14 associate justices)", 15),
    ("Court (consists of the chief and deputy chief justices and 9 judges)", 11),
    ("Court (consists of the chief justice and 7-11 judges)", None),
    ("Court (organized into 8 chambers)", None),
])
def test_courts_count_judges_only_when_the_text_is_plain(text, judges):
    assert courts(text) == [{"name": "Court", "judges": judges}]


def test_small_readers():
    assert chosen_by("president directly elected by popular vote; prime minister appointed by parliament") == "voters"
    assert chosen_by("the monarchy is hereditary") is None
    assert parties("A party (103), B party (2)") == [["A party", 103, None], ["B party", 2, None]]
    assert regions("none (dependency)") is None


def test_bundled_systems_are_whole():
    kinds = set(KINDS.values()) | {"semi", "crown", "realm", "territory"}
    for iso3 in all_countries():
        facts = about(iso3)
        if not (system := facts and facts["system"]):
            continue
        assert system["kind"] in kinds, iso3
        assert system["state"] and not re.search(r"\(since", system["state"]), iso3
        for chamber in system["chambers"]:
            assert sum(p[1] for p in chamber["parties"]) <= 1.02 * chamber["seats"], iso3
        assert all(len(court["name"]) < 80 for court in system["courts"]), iso3


@pytest.mark.parametrize(("iso3", "kind", "government"), [
    ("USA", "presidential", None), ("FRA", "semi", "Prime Minister"), ("DEU", "parliamentary", "Chancellor"),
    ("ESP", "crown", "President of the Government"), ("GBR", "crown", "Prime Minister"), ("CAN", "realm", "Prime Minister"),
    ("SAU", "ruler", "Prime Minister"), ("CHN", "party", "Premier"), ("IRN", "clergy", "President"), ("CHE", "council", None),
    ("ZAF", "assembly", None), ("MLI", "interim", "Prime Minister"), ("GRL", "territory", "Prime Minister"),
])
def test_bundled_kinds(iso3, kind, government):
    system = about(iso3)["system"]
    assert (system["kind"], system["government"]) == (kind, government)


def test_the_united_states():
    system = about("USA")["system"]
    assert system["courts"][0]["judges"] == 9 and system["deputy"] and system["review"]
    assert system["chosen_by"] == "college" and system["judges_by"] == ["state", "parliament"]
    assert [(c["seats"], sum(p[1] for p in c["parties"])) for c in system["chambers"]] == [(435, 435), (100, 100)]


def test_chambers_have_their_own_election_dates():
    dates = lambda iso3: [c["elected"] for c in about(iso3)["system"]["chambers"]]  # noqa: E731
    assert dates("FRA") == ["2024-07-07", "2023-09-24"]
    assert dates("JPN") == ["2024-10-27", "2025-07-20"]


def test_is_federal_reads_the_type_and_leaves_out_territories():
    assert is_federal("USA", "constitutional federal republic", False)
    assert is_federal("RUS", "semi-presidential federation", False)
    assert not is_federal("FRA", "semi-presidential republic", False)
    assert is_federal("ARG", "presidential republic", False)  # its constitution says so; the Factbook does not
    assert not is_federal("PRI", "organized territory; reference Puerto Rican Federal Relations Act", True)


def test_bundled_federations():
    federal = {c for c in all_countries() if ((about(c) or {}).get("system") or {}).get("federal")}
    assert {"USA", "DEU", "IND", "BRA", "CHE", "ARE", "ARG", "BIH"} <= federal
    assert not federal & {"FRA", "CHN", "GBR", "PRI"} and 20 <= len(federal) <= 30
