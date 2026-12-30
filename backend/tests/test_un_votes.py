"""UN voting positions: where each country stands, from its votes in the General Assembly."""

from app import un_votes
from scripts.build_reference import parse_un_votes

HEAD = '"","ccode","session","NVotesFP","IdealPointFP","iso3c","Countryname","year"\n'


def test_keeps_the_latest_year_and_known_countries():
    text = HEAD + '\n'.join([
        '"1",2,79,60,2.7,"USA","United States",2024',
        '"2",2,80,60,2.891349,"USA","United States",2025',
        '"3",710,80,60,-0.36899,"CHN","China",2025',
        '"4",999,80,60,1.0,"ZZZ","Nowhere",2025',
        '"5",220,80,60,NA,"FRA","France",2025',
    ])
    assert parse_un_votes(text) == [("CHN", 2025, -0.369), ("USA", 2025, 2.891)]


def test_gap_ranks_the_other_country_among_all(monkeypatch):
    votes = {"AAA": 0.0, "BBB": 0.5, "CCC": -1.0, "DDD": 2.0}
    monkeypatch.setattr(un_votes, "positions", lambda: (2025, votes))
    assert un_votes.gap("AAA", "BBB") == {"year": 2025, "a": 0.0, "b": 0.5, "gap": 0.5, "rank": 1, "of": 3}
    assert un_votes.gap("DDD", "CCC")["rank"] == 3  # the furthest from DDD
    assert un_votes.gap("AAA", "XKX") is None  # not a UN member


def test_the_bundled_file_is_complete():
    year, votes = un_votes.positions()
    assert year >= 2025 and len(votes) > 180
    assert votes["USA"] > votes["CHN"]
