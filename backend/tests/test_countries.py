import pytest

from app.countries import actor_to_iso3, all_countries, country_info, fips_to_iso3


@pytest.mark.parametrize("fips,iso3", [
    ("CH", "CHN"), ("SZ", "CHE"), ("GM", "DEU"), ("AU", "AUT"), ("AS", "AUS"),
    ("RS", "RUS"), ("UP", "UKR"), ("IS", "ISR"), ("UK", "GBR"),
    ("GZ", "PSE"), ("WE", "PSE"), ("KV", "XKX"),
])
def test_fips(fips, iso3):
    assert fips_to_iso3(fips) == iso3


def test_unknown_codes():
    assert fips_to_iso3("") is None
    assert fips_to_iso3("ZZ") is None
    assert actor_to_iso3("EUR") is None   # a region, not a country
    assert actor_to_iso3("USA") == "USA"


def test_map_has_france_and_norway(geojson):
    ids = {f["properties"]["iso3"] for f in geojson["features"]}
    assert {"FRA", "NOR", "XKX", "PSE", "TWN"} <= ids


def test_all_countries():
    countries = all_countries()
    assert countries["CHN"] == "China"
    assert countries["XKX"] == "Kosovo"
    assert "PSE" in countries
    assert "SCG" not in countries  # dissolved entities are dropped
    assert 240 < len(countries) < 260
    assert all(len(k) == 3 and k.isupper() for k in countries)


def test_country_info_has_flag_code_and_continent():
    assert country_info("FRA") == {
        "iso3": "FRA", "iso2": "FR", "name": "France", "continent": "Europe"
    }
    # "NA" is North America and Namibia's flag code, not a missing value
    assert country_info("NAM")["iso2"] == "NA"
    assert country_info("USA")["continent"] == "North America"
    assert all(country_info(c)["continent"] and country_info(c)["iso2"] for c in all_countries())
