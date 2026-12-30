"""Turning GDELT's messy author field into people."""

import pytest

from app.bylines import reporters


@pytest.mark.parametrize(("raw", "domain", "people"), [
    ("Rowena Mason", "theguardian.com", ["Rowena Mason"]),
    ("Ashlyn Walker;Aaron Johnson", "a.com", ["Ashlyn Walker", "Aaron Johnson"]),
    ("Sam Merriman;SAM MERRIMAN;POLITICAL CORRESPONDENT", "dailymail.com", ["Sam Merriman"]),
    ("LUIS ANDRES HENAO - Associated Press", "hngnews.com", ["Luis Andres Henao"]),
    ("Steve Peoples The Associated Press", "santafenewmexican.com", ["Steve Peoples"]),
    ("Amanda Parks Staff Writer", "woodwardnews.net", ["Amanda Parks"]),
    ("By Dr. Philip S. Chua", "asianjournal.com", ["Philip S. Chua"]),
    ("Jim Talamonti | The Center Square", "cities929.com", ["Jim Talamonti"]),
    ("Chris Morrison/KSHB 41", "kshb.com", ["Chris Morrison"]),
    ("Anna Smith, Ben O&#39;Neil and Carla de la Cruz", "a.com", ["Anna Smith", "Ben O'Neil", "Carla de la Cruz"]),
    ("Ludwig van der Berg", "a.com", ["Ludwig van der Berg"]),
    ("Дмитрий Белов", "a.ru", ["Дмитрий Белов"]),
])
def test_people_are_kept(raw, domain, people):
    assert reporters(raw, domain) == people


@pytest.mark.parametrize(("raw", "domain"), [
    ("AFP", "a.com"), ("Associated Press", "a.com"), ("The Associated Press", "a.com"), ("Agence France-Presse", "a.com"),
    ("ohtadmin", "a.com"), ("John", "odnako.org"), ("Name", "globalnews.ca"), ("F_400991", "a.cn"),
    ("Our Correspondent", "a.com"), ("Contributing Editor", "a.com"), ("TNIE online desk", "a.com"), ("Press Trust of India", "a.com"),
    ("VietNamNet News", "vietnamnet.vn"), ("Al Jazeera", "aljazeera.com"), ("Asian Journal", "asianjournal.com"),
    ("Bangkok Post Public Company Limited", "bangkokpost.com"), ("Virginia Department of Health", "wtkr.com"),
    ("Institute for the Study of War", "a.com"), ("Democracy Now!", "democracynow.org"), ("The Daily Blog", "a.com"),
    ("Bitwize - http://bitwize.com.lb", "a.com"), ("Submitted photo Eileen Gloster", "a.com"), ("RNZ | Te Reo Irirangi o Aotearoa", "rnz.co.nz"),
    ("", "a.com"), ("El-Balad Newsroom", "a.com"), ("PR Newswire", "a.com"), ("Reuters Staff", "a.com"), ("jane@site.com", "a.com"),
])
def test_everything_else_is_dropped(raw, domain):
    assert reporters(raw, domain) == []
