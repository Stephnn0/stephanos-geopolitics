"""How each country is governed, as parts and who chooses whom. Used by build_factbook.

Read from the Factbook's text. What it says loosely or no longer rightly is corrected below by hand.
"""

from __future__ import annotations

import re
from collections.abc import Callable

Field = Callable[[str], str]  # a path under "Government" -> its text

# kind: who really governs.
#   presidential  a president          semi           a president and a prime minister
#   assembly      a president whom parliament chooses   parliamentary  a prime minister, beside a ceremonial president
#   crown         a prime minister, beside a ceremonial monarch         realm   the same, with a governor-general
#   ruler         a monarch who governs                 party          one party
#   clergy        a religious leader above a president  council        several equals
#   interim       someone under temporary or exceptional rules          territory  a place under another country
KINDS = {
    **dict.fromkeys(("BHR", "JOR", "KWT", "LIE", "MAR", "MCO", "ARE", "BRN", "OMN", "QAT", "SAU", "SWZ", "VAT"), "ruler"),
    **dict.fromkeys(("CHN", "CUB", "LAO", "PRK", "VNM"), "party"),
    **dict.fromkeys(("AFG", "BFA", "ERI", "GNB", "HTI", "LBY", "MDG", "MLI", "MMR", "NER", "SDN", "SYR", "YEM"), "interim"),
    **dict.fromkeys(("FSM", "MHL", "SUR"), "assembly"),
    "CHE": "council", "IRN": "clergy", "USA": "presidential", "AND": "parliamentary",
    "KGZ": "presidential", "TUN": "presidential",  # under their constitutions of 2021 and 2022
    "GEO": "parliamentary", "TGO": "parliamentary",  # under those of 2018 and 2024
    "GUY": "presidential",  # the president is the first name on the winning list
}
# Federal by their constitutions, though the Factbook does not call them so.
FEDERAL = {"ARG", "BIH", "SDN"}
CHOSEN_BY = {"USA": "college", "EST": "parliament", "LBN": "parliament", "CHE": "parliament", "AGO": "voters", "GUY": "voters", "TUN": "voters", "AND": None, "PRK": "parliament"}
JUDGES_BY = {"MEX": ["voters"], "IRN": ["state"], "GBR": ["state", "government"], "DEU": ["parliament"], "AFG": ["state"]}
JUDGES = {"MEX": "Since a reform of the constitution in 2024, judges are elected by voters from lists drawn up by the three branches."}
STATE_TITLES = {"AND": "Co-princes", "SMR": "Captains Regent", "BIH": "Presidency of three", "WSM": "O le Ao o le Malo", "VAT": "Pope", "CHE": "Federal Council"}
GOVERNMENT_TITLES = {"FRA": "Prime Minister", "PRK": "Premier", "SMR": "Congress of State", "VAT": "Governorate", "TGO": "President of the Council"}

# Where a vice or deputy president exists, though the text on elections leaves them out.
DEPUTY = {"AGO", "BEN", "COL", "GAB", "GUY", "HND", "IND", "IRN", "LBR", "MDV", "MWI", "NAM", "NGA", "PER", "SLE", "SSD", "SYC", "TUR", "VEN", "VNM", "ZAF", "ZMB"}
# Bodies that stand above the offices everyone sees: (name, what it does).
ABOVE = {
    "CHN": ("Communist Party of China", "The only party that may govern. Its Politburo Standing Committee decides; the state carries it out."),
    "CUB": ("Communist Party of Cuba", "The only legal party. The constitution puts it above the state."),
    "LAO": ("Lao People's Revolutionary Party", "The only legal party. Its Politburo sets policy for the state."),
    "PRK": ("Workers' Party of Korea", "The ruling party. Its leader leads the state and the army too."),
    "VNM": ("Communist Party of Vietnam", "The only legal party. Its Politburo chooses the state's leaders."),
    "IRN": ("Assembly of Experts", "88 clerics, elected by voters from approved candidates. They choose the Supreme Leader."),
    "ARE": ("Federal Supreme Council", "The rulers of the 7 emirates. They choose the president from among themselves."),
    "VAT": ("College of Cardinals", "The cardinals under 80 choose the pope, who then rules alone."),
    "MYS": ("Conference of Rulers", "The 9 hereditary state rulers. They choose one of themselves as king, for 5 years."),
    "KHM": ("Royal Council of the Throne", "9 members, who choose the king from the royal family."),
}
# Where the Factbook's label is older than the constitution, or something else needs saying.
# What the cabinet runs, where listed by hand: (departments, independent agencies).
RUNS = {"USA": (
    ["State", "Treasury", "Defense", "Justice", "Interior", "Agriculture", "Commerce", "Labor", "Health and Human Services",
     "Housing and Urban Development", "Transportation", "Energy", "Education", "Veterans Affairs", "Homeland Security"],
    ["CIA", "EPA", "NASA", "Federal Reserve", "SEC", "Social Security", "Postal Service"],
)}
# The Factbook lists only the third of the US Senate elected in 2024. This is the whole Senate after that election.
SEATS = {("USA", "Senate"): [["Republican Party", 53, None], ["Democratic Party", 45, None], ["Independents", 2, None]]}
# The Factbook gives these the last election of one chamber for the other: only the reverse fits their terms.
SWAPPED = {"BIH", "CMR", "COD", "COG", "FRA", "IRL", "JPN", "LSO", "MDG", "OMN", "UZB", "ZAF"}
NOTES = {
    "KGZ": "Drawn under the constitution of 2021, which moved power to the president. The Factbook still calls it parliamentary.",
    "TUN": "Drawn under the constitution of 2022, which moved power to the president. The Factbook still calls it parliamentary.",
    "GEO": "Drawn under the constitution in force since 2018, which leaves the president a ceremonial role. The Factbook still calls it semi-presidential.",
    "TGO": "Drawn under the constitution of 2024, which moved power from the president to the President of the Council. The Factbook still calls it presidential.",
    "IRN": "The Guardian Council, 12 jurists and clerics, can block laws and candidates. The Supreme Leader names half of it.",
    "MEX": "Judges have been elected by voters since 2025, and the Supreme Court has 9 of them. The Factbook still describes the court before that.",
}

_STATE = ["Supreme Leader", "Taliban Leader", "State Affairs Commission President", "Sovereign Council Chair", "Emperor", "Grand Duke", "Sultan", "Amir", "King", "Prince", "President"]
_GOVERNMENT = [
    "President of the Government", "Prime Minister", "Premier", "Chancellor", "Taoiseach", "Minister of State", "Chairman of the Cabinet of Ministers",
    "Chairperson of the Council of Ministers", "Chief Executive", "Chief Minister", "Governor", "President",
]
_ASSEMBLY = r"(parliament|assembly|assemblies|congress|senate|legislature|legislative|council of the republic|knesset|national council|hural|diet|chamber|house of|cor\b|nitijela|majl[ie]s|riksdag|storting|folketing|jogorku|verkhovna|duma)"


def _title(text: str, known: list[str]) -> str | None:
    first = re.split(r"\(since|;|\n", text)[0]
    found = [(m.start(), -len(t), t) for t in known if (m := re.search(rf"\b{t}\b", first))]
    return min(found)[2] if found else None


def _same(state: str, government: str) -> bool:
    """One person holds both posts. Family names are in capitals."""
    a, b = (re.sub(r"[^A-Z ]", "", re.split(r"\(since", t)[0]) for t in (state, government))
    names = lambda t: {w for w in t.split() if len(w) > 2}  # noqa: E731
    return bool(names(a)) and names(a) == names(b)


def kind_of(iso3: str, government: str, territory: bool, same: bool, chosen_by: str | None) -> str | None:
    if iso3 in KINDS:
        return KINDS[iso3]
    text = government.lower()
    if territory:
        return "territory"
    if "commonwealth realm" in text and "monarchy" in text and iso3 != "GBR":
        return "realm"
    if "monarchy" in text:
        return "crown"
    if "semi-presidential" in text:
        return "semi"
    if "parliamentary" in text and "presidential" not in text:
        return "assembly" if same else "parliamentary"
    if "presidential" in text:
        return "assembly" if same and chosen_by == "parliament" else "presidential"
    return None


def chosen_by(text: str) -> str | None:
    """Who picks the president: voters, an electoral college or parliament. None if the text does not say."""
    text = re.sub(r"\([^)]*\)", "", text.lower())
    if m := re.search(r"\b(president|chief of state)\b.*", text, re.S):
        text = re.split(r"; (?:prime minister|chancellor|premier|chairman)", m[0])[0]
    if re.search(r"\bdirectly elected|elected directly|popular vote", text):
        return "voters"
    if re.search(r"electoral college|college of electors|federal convention|state assemblies", text):
        return "college"
    if re.search(rf"(elected|appointed|chosen)\b.{{0,60}}\bby\b.{{0,60}}{_ASSEMBLY}|two-thirds.*{_ASSEMBLY}", text, re.S):
        return "parliament"
    return None


def _plain(name: str) -> str:
    """The English name: "Senate (Senado)" and "Supreme Court or Cour Supreme" lose their second half."""
    return re.split(r"\s+or\s+(?=[A-ZÀ-Þ])|\s*\((?!Keeling)|\s*/|\s+-\s", name.strip())[0].strip(" ,;")


def parties(text: str) -> list[list]:
    found = []
    line = text.split("\n")[0]
    for part in line.split(";") if ";" in line else re.split(r"(?<=[\d)]),\s+", line):
        if m := re.search(r"\(?(\d[\d,]*)\)?\s*$", part.strip()):
            name = part.strip()[: m.start()].strip(" (-:,").replace("Crossover", "Crossbench")
            seats = int(m[1].replace(",", ""))
            if name and seats:
                short = re.search(r"\(([^()]{2,14})\)\s*$", name)
                plain = re.sub(r"\s*\([^()]*\)\s*$", "", name)
                found.append([plain if plain else name, seats, short[1] if short else None])
    known = [p for p in found if not re.match(r"others?\b", p[0], re.I)]
    other = sum(p[1] for p in found if p not in known)
    return [*sorted(known, key=lambda p: -p[1]), *([["Other", other, None]] if other else [])]


def chamber(field: Field, branch: str, name: str) -> dict | None:
    text = field(f"{branch}/number of seats")
    if not (m := re.match(r"[\d,]+", text)):
        return None
    seats = int(m[0].replace(",", ""))

    def how(word: str) -> int:
        if re.search(rf"\ball {word}", text) or re.fullmatch(rf"[\d,]+ \({word}[^;)]*\)", text):
            return seats
        found = re.search(rf"(\d[\d,]*) {word}", text)
        return int(found[1].replace(",", "")) if found else 0

    held = parties(field(f"{branch}/parties elected and seats per party"))
    # An election for part of the seats does not say who holds the rest.
    if not 0.8 * seats <= sum(p[1] for p in held) <= 1.02 * seats:
        held = []
    return {
        "name": _plain(field(f"{branch}/chamber name")) or name, "seats": seats,
        "direct": how("directly elected"), "indirect": how("indirectly elected"), "appointed": how("appointed"),
        "parties": held, "term": field(f"{branch}/term in office"),
        "elected": _date(field(f"{branch}/most recent election date")), "next": field(f"{branch}/expected date of next election"),
        "women": field(f"{branch}/percentage of women in chamber"),
    }


def _date(text: str) -> str | None:
    """"11/5/2024 to 11/9/2024" -> its last day, as 2024-11-09."""
    found = re.findall(r"(\d{1,2})/(\d{1,2})/(\d{4})", text)
    return "{2}-{0:0>2}-{1:0>2}".format(*found[-1]) if found else None


_JUDGES = r"(?:\w+[ -])?(?:justices|judges|magistrates|members|ministers|jurists)"


def courts(text: str) -> list[dict]:
    """Up to three highest courts, with the number of judges where the text gives one plain number."""
    found = []
    for part in re.split(r";\s*(?![^(]*\))", text.split("\n")[0]):
        name = re.sub(r"^(regionally, )?the (?=[A-Z])", "", _plain(part))
        name = re.split(r",? (?:consists|includes|is|are|was|has|heard|provides)\b", name)[0]
        if not name[:1].isupper() or len(name) > 80 or re.match(r"(ECSC|SCC|High Court is|Court (is|travels))\b", name) or not re.search(r"court|tribunal|council|chamber|judici", name, re.I):
            continue
        inside = part[part.find("(") + 1 :] if "(" in part else ""
        count = None
        if m := re.match(rf"(?:court )?(?:consists of |has )?(\d+)(?: \w+)? ?{_JUDGES}", inside):
            count = int(m[1])
        elif m := re.match(rf"consists of the chief and deputy chief justices and (\d+) {_JUDGES}", inside):
            count = int(m[1]) + 2
        elif m := re.match(rf"consists of (?:the|a|its) (?:chief|court|chairm|chairp|president)[\w ]*?(, (?:deputy|vice)[\w ]*,)?(?: court)? ?(?:and|and the) (\d+) {_JUDGES}", inside):
            count = int(m[2]) + (2 if m[1] else 1)
        if not any(name in c["name"] for c in found):
            found.append({"name": name, "judges": count})
    return found[:3]


def regions(text: str) -> str | None:
    """"50 states and 1 district*; Alabama..." -> "50 states and 1 district"."""
    first = re.split(r"[;:\n]", re.sub(r"\([^)]*\)", "", text))[0].replace("*", "")
    first = re.sub(r"\s+(?=,)", "", " ".join(first.split())).strip(" ,")
    return first if re.match(r"\d", first) and len(first) < 90 else None


def is_federal(iso3: str, government: str, territory: bool) -> bool:
    """Whether its states have powers of their own that the centre cannot take away."""
    return not territory and (iso3 in FEDERAL or bool(re.search(r"\bfederal\b|\bfederation\b", government.lower())))


def build_government(iso3: str, field: Field) -> dict | None:
    """The parts of one government, or None for a place without one."""
    executive = "Executive branch"
    state, head = field(f"{executive}/chief of state"), field(f"{executive}/head of government")
    text = field(f"{executive}/election/appointment process")
    government, territory = field("Government type").split("\n")[0], bool(field("Dependency status"))
    if not head and not field("Legislative branch/legislature name"):
        return None
    same = _same(state, head)
    by = CHOSEN_BY[iso3] if iso3 in CHOSEN_BY else chosen_by(text)
    kind = kind_of(iso3, government, territory, same, by)
    if kind is None:
        return None

    parliament = _plain(field("Legislative branch/legislature name"))
    branches = ("Legislative branch - lower chamber", "Legislative branch - upper chamber", "Legislative branch")
    found = courts(field("Judicial branch/highest court(s)"))
    if iso3 == "MEX" and found:
        found[0]["judges"] = 9
    chambers = [c for b in branches if (c := chamber(field, b, parliament))]
    for c in chambers:
        c["parties"] = SEATS.get((iso3, c["name"]), c["parties"])
    judges, legal = field("Judicial branch/judge selection and term of office"), field("Legal system").lower()
    if iso3 in SWAPPED and len(chambers) == 2:
        chambers[0]["elected"], chambers[1]["elected"] = chambers[1]["elected"], chambers[0]["elected"]
    judges = JUDGES.get(iso3, judges)
    how = judges.lower()
    return {
        "kind": kind,
        "federal": is_federal(iso3, government, territory),
        "state": STATE_TITLES.get(iso3) or _title(state, _STATE) or "Head of state",
        "government": None if same or head.startswith("Vice President") else GOVERNMENT_TITLES.get(iso3) or _title(head, _GOVERNMENT) or "Head of government",
        "chosen_by": None if kind in ("territory", "crown", "realm", "ruler") else by,
        "deputy": iso3 in DEPUTY or (
            kind not in ("territory", "crown", "realm", "ruler", "council")
            and bool(re.search(r"\b(vice|deputy) president", f"{re.sub('formerly.*', '', text)} {head}".lower()))
        ),
        "above": dict(zip(("name", "text"), ABOVE[iso3])) if iso3 in ABOVE else None,
        "note": NOTES.get(iso3),
        "departments": RUNS.get(iso3, ([], []))[0], "agencies": RUNS.get(iso3, ([], []))[1],
        "governor_elected": bool(re.search(r"(governor|premier|chief minister|mayor)\b[^;]*\bdirectly elected", text.lower())),
        "how": text, "cabinet": field(f"{executive}/cabinet").split("\n")[0],
        "parliament": parliament or None,
        "chambers": chambers,
        "courts": found,
        "judges": judges,
        "judges_by": JUDGES_BY[iso3] if iso3 in JUDGES_BY else [who for who, words in (
            ("state", r"(appointed|nominate[sd]?|appoints)[^;]*\b(president of the republic|president|monarch|king|queen|emperor|amir|sultan|governor|supreme leader|pope)\b|president (nominates|appoints)|royal decree"),
            ("voters", r"popular vote|elected by (the )?(people|voters)"),
            ("government", r"(appointed|nominated)[^;]*\b(prime minister|chancellor|premier|cabinet)\b"),
            ("parliament", rf"(elected|appointed|nominated|confirm\w*|approv\w*|consent)[^;]*\b{_ASSEMBLY}"),
        ) if re.search(words, how)],
        "review": iso3 != "CHE" and "judicial review" in legal and not re.search(r"\b(no|non-?binding|limited|not)\b[^;,]{0,30}judicial review", legal),
        "regions": regions(field("Administrative divisions")),
    }
