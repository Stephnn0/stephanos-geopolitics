"""Who runs a country: two sources, and the newer one wins."""

import json

import httpx
import pytest

from datetime import date

from app.sources import leaders
from app.sources.leaders import parse_cabinet, parse_heads, parse_ministers


def wd(*rows):
    """Wikidata's reply, from short rows."""
    return json.dumps({"results": {"bindings": [{k: {"value": v} for k, v in r.items()} for r in rows]}}).encode()


def head(iso="KEN", role="state", name="William Ruto", start="2022-09-13T00:00:00Z", q="Q1", **more):
    return {"iso": iso, "role": role, "person": f"http://www.wikidata.org/entity/{q}", "personLabel": name, "start": start, **more}


def minister(kind_pos="P1", name="A B", start="2024-01-01T00:00:00Z", iso="KEN", **more):
    return {"iso": iso, "pos": kind_pos, "posLabel": "Minister of X", "person": "http://www.wikidata.org/entity/Q9",
            "personLabel": name, "start": start, **more}


def cia(*leaders, updated="2025-08-08 11:27:45"):
    page = {"date_updated": updated, "leaders": [{"title": t, "name": n, "honorific": ""} for t, n in leaders]}
    return json.dumps({"result": {"data": {"page": page}}}).encode()


def pick(*args, **more):
    return leaders.pick(*args, today=date(2026, 12, 30), **more)


KENYA = parse_cabinet([cia(
    ("Pres.", "William Samoei RUTO"), ("Dep. Pres.", "Abraham Kithure KINDIKI"),
    ("Cabinet Sec. for Defense", "Roselinda Soipan TUYA"), ("Min. of Education", "Julius OGAMBA"),
    ("Cabinet Sec. for Foreign & Diaspora Affairs", "Wycliffe MUDAVADI"),
    ("Cabinet Sec. for National Treasury & Economic Planning", "John MBADI Ng'ongo"),
    ("Cabinet Sec. for Interior & National Administration", "Onesmus MURKOMEN"),
)])


def test_heads_are_kept_per_role_with_their_latest_party():
    got = parse_heads([wd(
        head(partyLabel="Old Party", pstart="1990-01-01T00:00:00Z"), head(partyLabel="New Party", pstart="2021-01-01T00:00:00Z"),
        head(role="government"), head(iso="ZZZ"),
    )])
    assert list(got) == ["KEN"]
    assert got["KEN"]["state"] == {"name": "William Ruto", "party": "New Party", "since": "2022-09-13", "id": "Q1"}
    assert got["KEN"]["government"]["party"] is None


def test_two_statements_for_one_role_keep_the_newest():
    got = parse_heads([wd(head(name="Old"), head(name="New", start="2026-01-01T00:00:00Z"))])
    assert got["KEN"]["state"]["name"] == "New"


def test_an_empty_reply_is_an_error():
    with pytest.raises(ValueError):
        parse_heads([wd()])


def test_cabinet_is_readable():
    assert KENYA["as_of"] == "2025-08-08"
    assert KENYA["leaders"][0] == {"office": "President", "name": "William Samoei Ruto"}
    assert KENYA["leaders"][5] == {"office": "Cabinet Secretary for National Treasury and Economic Planning", "name": "John Mbadi Ng'ongo"}


def test_acting_and_empty_posts():
    got = parse_cabinet([cia(("Min. of Defense", "LI Qiang (Acting)"), ("Min. of Justice", ""), ("Min. of Finance", "(Vacant)"))])
    assert got["leaders"] == [{"office": "Minister of Defense (acting)", "name": "Li Qiang"}]


def test_ministers_come_from_the_newest_holder_only():
    """If the last person in the post has left, nobody is shown, not the one before."""
    got = parse_ministers([
        wd(minister(name="Old", start="2020-01-01T00:00:00Z"), minister(name="Now")),
        wd(minister(name="Still open", start="2020-01-01T00:00:00Z"), minister(name="Left", end="2025-01-01T00:00:00Z")),
        wd(minister(name="Died", dead="2025-01-01T00:00:00Z")), wd(minister(iso="ZZZ")), wd(),
    ])
    assert [m["name"] for m in got["KEN"]] == ["Now"]


def heads(**roles):
    return {r: {"name": n, "party": None, "since": s, "id": "Q1"} for r, (n, s) in roles.items()}


def test_five_people_one_line_each():
    both = heads(state=("William Ruto", "2022-09-13"), government=("William Ruto", "2022-09-13"))
    people = pick(both, KENYA, [])
    assert [p["name"] for p in people] == [
        "William Ruto", "Abraham Kithure Kindiki", "Wycliffe Mudavadi", "Roselinda Soipan Tuya", "John Mbadi Ng'ongo",
    ]
    assert people[0]["office"] == "Head of state and government"
    assert (people[0]["source"], people[1]["source"], people[1]["as_of"]) == ("Wikidata", "CIA World Leaders", "2025-08-08")


def test_a_cabinet_from_before_the_current_government_is_not_used():
    new = heads(state=("New Person", "2026-03-08"), government=("Someone Else", "2025-09-01"))
    people = pick(new, KENYA, [{"kind": "defence", "office": "Minister of Defence", "name": "Late", "since": "2026-04-01", "id": "Q2"},
                               {"kind": "foreign", "office": "Foreign Minister", "name": "Early", "since": "2020-01-01", "id": "Q3"}])
    assert [p["name"] for p in people] == ["New Person", "Someone Else", "Late"]


def test_a_newer_directory_corrects_a_stale_head():
    """Wikidata still had a prime minister who resigned years ago; the newer directory did not."""
    stale = heads(state=("Abdel Fattah al-Burhan", "2019-04-12"), government=("Abdalla Hamdok", "2019-08-21"))
    sudan = parse_cabinet([cia(("Chairman, Sovereign Council", "Abd-al-Fatah al-BURHAN Abd-al-Rahman"), ("Prime Min.", "Kamil IDRIS"))])
    people = pick(stale, sudan, [])
    assert [(p["office"], p["name"]) for p in people] == [
        ("Head of state", "Abdel Fattah al-Burhan"), ("Prime Minister", "Kamil Idris"),
    ]


def test_without_wikidata_the_directory_is_enough():
    assert [p["name"] for p in pick({}, KENYA, [])][:2] == ["William Samoei Ruto", "Abraham Kithure Kindiki"]
    assert pick({}, None, []) == []


def wikidata(request):
    return httpx.Response(200, content=wd(head()) if "?role" in request.url.params["query"] else wd())


def test_the_right_ministry_is_found():
    """Not digital economy for finance, civil defence for defence, or a junior minister."""
    cabinet = parse_cabinet([cia(
        ("Min. of Digital Economy", "Wrong ONE"), ("Min. of Economy & Planning", "Wrong TWO"), ("Min. of Finance", "Right FINANCE"),
        ("Min. of Civil Defense & Emergencies", "Wrong THREE"), ("Min. of Defense Industry", "Wrong FOUR"),
        ("Min. of State for Foreign Affairs", "Wrong FIVE"), ("Min. of Foreign Trade", "Wrong SIX"),
        ("Dep. Min. of Interior", "Wrong SEVEN"), ("Home Sec.", "Right HOME"),
        ("Dep. Prime Min. & Min. of Foreign Affairs & Immigrants", "Right FOREIGN"),
    )])
    assert [p["name"] for p in pick({}, cabinet, [])] == ["Right Foreign", "Right Finance", "Right Home"]


def test_each_post_uses_the_newer_source():
    late = [{"kind": "defence", "office": "Minister of Defence", "name": "New Defence", "since": "2026-01-01", "id": "Q2"},
            {"kind": "finance", "office": "Minister of Finance", "name": "Older Finance", "since": "2024-01-01", "id": "Q3"}]
    both = heads(state=("William Ruto", "2022-09-13"), government=("William Ruto", "2022-09-13"))
    names = [p["name"] for p in pick(both, KENYA, late)]
    assert "New Defence" in names and "Roselinda Soipan Tuya" not in names and "Older Finance" not in names


def test_a_cabinet_older_than_three_years_is_not_current():
    old = parse_cabinet([cia(("Min. of Defense", "Old ONE"), updated="2022-09-12 00:00:00")])
    assert pick(heads(state=("A Person", "2019-04-12")), old, []) [1:] == []


def test_a_new_head_of_state_does_not_end_the_prime_ministers_cabinet():
    new_king = heads(state=("New King", "2026-01-01"), government=("Same Premier", "2024-01-01"))
    cabinet = parse_cabinet([cia(("Prime Min.", "Same PREMIER"), ("Min. of Defense", "Still HERE"))])
    assert [p["name"] for p in pick(new_king, cabinet, [])] == ["New King", "Same Premier", "Still Here"]


def test_the_last_president_is_not_head_of_government():
    """In a presidential republic, a head of government from before the president is a leftover."""
    benin = heads(state=("New President", "2026-05-24"), government=("Last President", "2016-04-06"))
    assert [p["name"] for p in pick(benin, None, [], presidential=True)] == ["New President"]
    assert len(pick(benin, None, [], presidential=False)) == 2


def test_a_head_of_state_missing_from_the_directory_stays_unless_another_is_listed():
    """The directory lists Canada's ministers, not its king."""
    canada = parse_cabinet([cia(("Prime Min.", "Mark CARNEY"), ("Pres., King's Privy Council", "Dominic LEBLANC"), ("Pres., Treasury Board", "Shafqat ALI"))])
    both = heads(state=("Charles III", "2022-09-08"), government=("Mark Carney", "2025-03-14"))
    assert [p["name"] for p in pick(both, canada, [])] == ["Charles III", "Mark Carney"]


def test_a_head_without_a_date_is_checked_against_a_recent_directory():
    malawi = parse_cabinet([cia(("Pres.", "Peter MUTHARIKA"))])
    undated = heads(state=("Peter Mutharika", "2025-10-04"), government=("Lazarus Chakwera", None))
    assert [p["name"] for p in pick(undated, malawi, [])] == ["Peter Mutharika"]
    old = {**malawi, "as_of": "2022-01-01"}
    assert len(pick(undated, old, [])) == 2


def test_a_relative_in_the_cabinet_does_not_hide_a_change():
    laos = parse_cabinet([cia(("Prime Min.", "Saleumxai KOMMASIT"), ("Min. of Defense", "Viengsavath SIPHANDONE"))])
    old = heads(government=("Sonexay Siphandone", "2022-12-30"))
    assert pick(old, laos, [])[0]["name"] == "Saleumxai Kommasit"


def test_two_spellings_are_one_person():
    """Wikidata's spelling and date are kept, instead of taking them for someone new."""
    cyprus = parse_cabinet([cia(("Pres.", "Nikos CHRISTODOULIDIS"))])
    one = pick(heads(state=("Nicos Christodoulides", "2023-02-28")), cyprus, [])
    assert [(p["name"], p["since"]) for p in one] == [("Nicos Christodoulides", "2023-02-28")]


def test_saudi_arabias_prime_minister_is_corrected():
    """Wikidata still has the king, who gave the post up on 27 September 2022."""
    king = {"name": "Salman", "since": "2015-01-23T00:00:00Z", "q": "Q367825"}
    got = parse_heads([wd(head(iso="SAU", **{"name": king["name"], "start": king["since"], "q": king["q"]}),
                          head(iso="SAU", role="government", name=king["name"], start=king["since"], q=king["q"]))])
    assert got["SAU"]["government"]["name"] == "Mohammed bin Salman"
    later = parse_heads([wd(head(iso="SAU", role="government", name="Someone New", start="2027-01-01T00:00:00Z", q="Q5"))])
    assert later["SAU"]["government"]["name"] == "Someone New"


def test_names_keep_their_numerals():
    got = parse_cabinet([cia(("King", "ABDALLAH II"), ("Min. of Defense", "Ashraf Salem ZAHER,"))])
    assert [p["name"] for p in got["leaders"]] == ["Abdallah II", "Ashraf Salem Zaher"]


def test_two_parties_at_once_are_both_named():
    got = parse_heads([wd(head(partyLabel="Labour"), head(partyLabel="Co-operative"))])
    assert got["KEN"]["state"]["party"] == "Co-operative and Labour"


def test_route(online):
    online.replies["query.wikidata.org"] = wikidata
    online.replies["www.cia.gov"] = httpx.Response(200, content=cia(("Pres.", "William RUTO"), ("Min. of Defense", "Xavier YOUNG")))
    got = online.get("/api/country/KEN/leaders").json()
    assert [p["name"] for p in got["people"]] == ["William Ruto", "Xavier Young"] and got["missing"] == []


def test_route_says_which_source_is_down(online):
    online.replies["query.wikidata.org"] = wikidata
    got = online.get("/api/country/KEN/leaders").json()
    assert got["missing"] == ["CIA World Leaders"] and len(got["people"]) == 1


def test_route_is_503_when_nothing_answers(online):
    assert online.get("/api/country/KEN/leaders").status_code == 503
