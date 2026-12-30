"""US sanctions list: how many listed names have an address in each country."""

import logging

import httpx
import pytest

from app.sources.ofac import parse_ofac


def sdn(*rows):
    lines = [f'{i},"NAME {i}",-0- ,"{programs}",-0- ,-0- ' for i, programs in rows]
    return ("\r\n".join([*lines, "\x1a"])).encode()  # the real file ends with a lone control character


def add(*rows):
    return "\r\n".join(f'{i},{n},"Street","City","{c}",-0- ' for n, (i, c) in enumerate(rows)).encode()


def test_a_name_counts_once_per_country_however_many_addresses():
    parsed = parse_ofac([sdn((1, "CUBA"), (2, "CUBA")), add((1, "Spain"), (1, "Spain"), (1, "Cuba"), (2, "Spain"))])
    assert parsed["ESP"]["names"] == 2
    assert parsed["CUB"]["names"] == 1


def test_programmes_are_split_and_the_largest_come_first():
    parsed = parse_ofac([
        sdn((1, "UKRAINE-EO13662] [RUSSIA-EO14024"), (2, "RUSSIA-EO14024")), add((1, "Russia"), (2, "Russia")),
    ])
    assert parsed["RUS"]["programs"] == [["RUSSIA-EO14024", 2], ["UKRAINE-EO13662", 1]]


@pytest.mark.parametrize("name,iso3", [
    ("Iran", "IRN"), ("Burma", "MMR"), ("Korea, North", "PRK"), ("Korea, South", "KOR"),
    ("Congo, Democratic Republic of the", "COD"), ("Congo, Republic of the", "COG"),
    ("Region: Gaza", "PSE"), ("Region: Crimea", "UKR"), ("Cote d Ivoire", "CIV"), ("Bahamas, The", "BHS"),
    ("North Macedonia, The Republic of", "MKD"), ("Czech Republic", "CZE"), ("Turkey", "TUR"),
])
def test_country_names(name, iso3):
    assert list(parse_ofac([sdn((1, "X")), add((1, name))])) == [iso3]


def test_empty_and_unknown_countries_are_skipped_and_unknown_ones_logged(caplog):
    with caplog.at_level(logging.INFO):
        assert parse_ofac([sdn((1, "X")), add((1, "-0- "), (1, "Atlantis"), (1, "Peru"))]).keys() == {"PER"}
    assert "Atlantis" in caplog.text and "-0-" not in caplog.text


def test_an_error_page_is_not_a_list():
    with pytest.raises(ValueError):
        parse_ofac([b"<html>Sorry</html>", b"<html>Sorry</html>"])


def test_country_sanctions_route(online):
    files = {"sdn.csv": sdn((1, "CUBA")), "add.csv": add((1, "Spain"))}
    online.replies["www.treasury.gov"] = lambda r: httpx.Response(200, content=files[r.url.path.split("/")[-1]])
    body = online.get("/api/country/ESP/sanctions").json()
    assert (body["names"], body["programs"], body["stale"]) == (1, [["CUBA", 1]], False)
    assert online.get("/api/country/FRA/sanctions").json()["names"] == 0


def test_country_sanctions_unavailable(online):
    assert online.get("/api/country/ESP/sanctions").status_code == 503


def test_a_web_page_with_commas_is_not_a_list():
    """It parses as CSV, and an empty result would replace the saved list."""
    page = b"<html>\nSorry, the, service, is, down\nAll, rights, reserved, by, us, all\n</html>"
    for bodies in ([page, page], [sdn((1, "CUBA")), page], [page, add((1, "Spain"))]):
        with pytest.raises(ValueError):
            parse_ofac(bodies)
