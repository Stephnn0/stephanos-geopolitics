"""GDELT's author field -> the people in it. Sites also put agencies, desks and logins there."""

from __future__ import annotations

import html
import re

_SPLIT = re.compile(r"\s*(?:[;,|/•·]|\s[-–—]\s|\band\b|&)\s*")
_BEFORE = re.compile(r"^(by|dr|prof|mr|mrs|ms|sir)\b\.?\s+", re.I)
# What often follows a name in the same field.
_AFTER = re.compile(
    r"\s+(the\s+)?(associated press|staff (writer|reporter)|(senior |political |chief )?(reporter|correspondent)"
    r"|reuters|afp|ap)$",
    re.I,
)
# Any of these words means an organisation, a role or a placeholder. A person could be called
# Post or Price; losing one of them is better than ranking a newsroom as a reporter.
_NOT_PEOPLE = re.compile(
    r"\b(admin|administrator|agency|agence|associated|association|author|blog|board|broadcasting|bureau|centre|center"
    r"|chronicle|column|committee|company|contributed|contributing|contributor|correspondents?|council|daily|department"
    r"|desk|digital|editors?|editorial|foundation|gazette|government|group|guest|herald|inc|institute|international"
    r"|journal|limited|live|ltd|magazine|media|ministry|network|news|newspaper|newsroom|newswire|office|online|photo"
    r"|photographer|post|press|producer|radio|redac\w*|redak\w*|reporters?|reuters|service|special|staff|submitted"
    r"|supplied|team|television|times|tribune|trust|tv|university|web|website|wire|writers?|xinhua|your)\b",
    re.I,
)
_SMALL = {"de", "del", "della", "der", "den", "di", "da", "do", "dos", "das", "du", "van", "von", "la", "le", "el",
          "al", "bin", "bint", "ibn", "abu", "ten", "ter", "y", "e", "zu", "af"}
_WORD = re.compile(r"[^\W\d_]+(?:['’\-.][^\W\d_]+)*\.?")
MOST_WORDS = 5


def _spelled(name: str) -> str:
    """SAM MERRIMAN -> Sam Merriman. Mixed case is left alone, so McKay stays McKay."""
    return re.sub(r"[^\W\d_]+", lambda m: m[0].capitalize(), name) if name.isupper() else name


def _is_person(name: str, domain: str) -> bool:
    words = name.split()
    if not 2 <= len(words) <= MOST_WORDS or words[0].lower() == "the" or _NOT_PEOPLE.search(name):
        return False
    if not all(_WORD.fullmatch(w) and (w.lower() in _SMALL or not w[0].islower()) for w in words):
        return False
    return re.sub(r"\W", "", name).lower() not in re.sub(r"\W", "", domain)  # "Al Jazeera" on aljazeera.com


def reporters(raw: str, domain: str) -> list[str]:
    """Each person once, in the order given. Needs a first and a last name."""
    found: dict[str, str] = {}
    for part in _SPLIT.split(html.unescape(raw)):
        name = " ".join(part.split())
        while (shorter := _AFTER.sub("", _BEFORE.sub("", name))) != name:
            name = shorter
        name = _spelled(name)
        if _is_person(name, domain):
            found.setdefault(name.casefold(), name)
    return list(found.values())
