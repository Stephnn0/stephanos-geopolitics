"""The bundled country file: how it is made, and what is in it."""

import re

from app.countries import all_countries
from app.factbook import BLOCKS, about, traits
from scripts.build_factbook import build_country, clean, slug


def test_clean_turns_html_into_plain_paragraphs():
    assert clean("<p>One&nbsp;two.</p><p><strong>volcanism:</strong> a<br><br>b </p>") == "One two.\nvolcanism: a\nb"
    assert clean("none ;  x\n\n") == "none ; x"
    assert clean("Somali <1%, other >2%") == "Somali <1%, other >2%"


def test_build_country_picks_fields_and_the_newest_year():
    raw = {
        "Introduction": {"Background": {"text": "<p>Old.</p>"}},
        "Government": {
            "Country name": {"conventional long form": {"text": "Republic of X"}, "etymology": {"text": "from a river"}},
            "Government type": {"text": "presidential republic"},
            "Capital": {"name": {"text": "Xville; note"}},
            "Independence": {"text": "12 December 1963 (from the UK)"},
        },
        "Military and Security": {"Military expenditures": {"M 2024": {"text": "1.1% of GDP"}, "M 2023": {"text": "9%"}}},
        "Geography": {"Area": {"total ": {"text": "5 sq km"}}},
    }
    c = build_country(raw)
    assert (c["long_name"], c["government"], c["capital"]) == ("Republic of X", "presidential republic", "Xville")
    assert c["founded"] == "12 December 1963 (from the UK)" and c["background"] == "Old."
    assert ["Military spending", "1.1% of GDP"] in c["blocks"]["security"]
    assert ["Total area", "5 sq km"] in c["blocks"]["geography"]
    assert "technology" in c["blocks"] and c["blocks"]["technology"] == []


def test_slug_matches_the_leaders_directory():
    assert slug("Cote d'Ivoire") == "cote-divoire"
    assert slug("Holy See (Vatican City)") == "holy-see-vatican-city"
    assert slug("Congo, Democratic Republic of the") == "congo-democratic-republic-of-the"


def test_bundled_file_covers_the_world():
    found = [c for c in all_countries() if about(c)]
    assert len(found) >= 240
    kenya = about("KEN")
    assert kenya["government"] == "presidential republic" and "1963" in kenya["founded"]
    assert kenya["leaders_page"] == "kenya" and about("USA")["leaders_page"] is None
    assert list(kenya["blocks"]) == BLOCKS and all(kenya["blocks"][b] for b in BLOCKS)
    assert about("REU") is None


def test_bundled_file_has_no_markup_and_no_officials():
    """People change: names of leaders come from live sources only."""
    for iso3 in all_countries():
        for rows in (about(iso3) or {"blocks": {}})["blocks"].values():
            for label, text in rows:
                assert not re.search(r"</?[a-z]|&\w+;", text) and text.strip(), (iso3, label)
                assert "chief of state" not in label.lower() and "head of government" not in label.lower()


def test_traits_sort_every_country_with_a_government():
    found = traits()
    assert found["USA"] == {"system": "presidential", "structure": "federal"}
    assert found["FRA"] == {"system": "semi", "structure": "unitary"}
    assert found["GRL"] == {"system": "territory"}  # neither: it belongs to another country
    assert "ATA" not in found and len(found) > 230
