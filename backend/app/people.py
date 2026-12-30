"""GDELT's list of people named in a story -> names fit to show."""

from __future__ import annotations

import re
from functools import lru_cache

from app.bylines import SMALL, is_person


_ONE_SPELLING = re.compile(r"\bZelensk(yy|iy|yi|yj)\b")
# Seen among the 300 most frequent "people" of 2020 to 2026.
_NOT_PEOPLE = re.compile(
    r"\b(whatsapp|linkedin|facebook|instagram|youtube|twitter|tiktok|getty|wikimedia|prime minister|asia pacific"
    r"|lok sabha|khan younis|saint vincent|baltic states|cox bazar|nagorno karabakh|al qaeda|our lady|phnom penh"
    r"|deir al-balah|(?<!ho )chi minh)\b", re.I,
)
_SAME = {
    "Tayyip Erdogan": "Recep Tayyip Erdogan", "Tayyip Erdo": "Recep Tayyip Erdogan", "Sergei Lavrov": "Sergey Lavrov",
    "Aleksandr Lukashenko": "Alexander Lukashenko", "Pope Franci": "Pope Francis", "Bashar Assad": "Bashar Al-Assad",
    "Aleksandar Vu": "Aleksandar Vucic", "Gitanas Naus": "Gitanas Nauseda", "Yoon Suk-Yeol": "Yoon Suk Yeol",
    "Lee Jae-Myung": "Lee Jae Myung", "Abdel Fattah Al-Sisi": "Abdel Fattah El-Sisi", "Ahmed Tinubu": "Bola Tinubu",
    "John Dramani Mahama": "John Mahama", "Dankwa Akufo": "Nana Akufo-Addo", "Nana Akufo": "Nana Akufo-Addo",
    "Luiz Inacio Lula": "Luiz Inacio Lula da Silva", "Jovenel Mo": "Jovenel Moise", "Moammar Gadhafi": "Muammar Gaddafi",
}
# GDELT's list of people never holds these, though its list of all names does. The daily archive has no such list.
MISSED = ("Emmanuel Macron", "Xi Jinping", "Kim Jong Un", "Mohammed bin Salman", "Rishi Sunak")


def _spelled(name: str) -> str:
    """ursula von der leyen -> Ursula von der Leyen. The list is all lower case."""
    first, *rest = name.split()
    words = [first.title(), *(w if w in SMALL else w.title() for w in rest)]
    return re.sub(r"\bMc([a-z])", lambda m: "Mc" + m[1].upper(), _ONE_SPELLING.sub("Zelensky", " ".join(words)))


def tidy(name: str) -> str | None:
    """One spelling per leader, and None for what is no person."""
    name = re.sub(r" le ", " Le ", name)  # Marine Le Pen
    return None if _NOT_PEOPLE.search(name) else _SAME.get(name, name)


def missed(all_names: str) -> list[str]:
    """Which of MISSED are in the list of all names, written "Name,position;Name,position"."""
    found = {n.rsplit(",", 1)[0].lower() for n in all_names.split(";")}
    return [name for name in MISSED if name.lower() in found]


@lru_cache(maxsize=100_000)  # the same names come back in thousands of stories
def _person(raw: str) -> str | None:
    name = tidy(_spelled(raw)) if raw.strip() else None
    return name if name and is_person(name, "") else None


def towns(places: str) -> set[str]:
    """The first part of each place: "Las Vegas, Nevada, United States" -> "las vegas"."""
    return {p.split("#")[1].split(",")[0].strip().lower() for p in places.split(";") if p.count("#") > 1}


def people(names: str, places: str) -> list[str]:
    """Each person once. `places` is the same story's list of places: "Las Vegas" is not a person."""
    here = towns(places)
    return list(dict.fromkeys(name for n in names.split(";") if n not in here and (name := _person(n))))
