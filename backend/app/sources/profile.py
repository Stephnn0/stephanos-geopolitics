"""Yearly figures for comparing countries, in separate domains. There is no overall score."""

import json
from datetime import timedelta

from app.countries import all_countries, country_info
from app.datasets import Dataset
from app.facts import parse_indicator


def parse_worldbank(bodies: list[bytes]) -> dict[str, list]:
    """ISO alpha-3 -> [value, year], without the World Bank's regional groups."""
    known = all_countries()
    return {k: v for k, v in parse_indicator(json.loads(bodies[0])).items() if k in known}


def parse_unhcr(bodies: list[bytes]) -> dict[str, dict[str, list]]:
    """People displaced from each country: refugees abroad, and displaced at home."""
    reply = json.loads(bodies[0])
    if reply["maxPages"] != 1:
        raise ValueError(f"UNHCR sent page 1 of {reply['maxPages']}")
    known = all_countries()
    found: dict[str, dict[str, list]] = {"refugees": {}, "displaced": {}}
    for r in sorted(reply["items"], key=lambda r: r["year"]):  # so the newest year is kept
        for name, field in (("refugees", "refugees"), ("displaced", "idps")):
            if r["coo_iso"] in known and str(r[field]).isdigit():
                found[name][r["coo_iso"]] = [int(r[field]), r["year"]]
    if not found["refugees"]:
        raise ValueError("UNHCR sent no countries")
    # UNHCR counts the people it helps, so 0 often means that nobody counted. Show no data.
    return {name: {c: v for c, v in table.items() if v[0]} for name, table in found.items()}


# key, label, then the metrics as (table key, label, unit)
DOMAINS = [
    ("economy", "Economy", [
        ("NY.GDP.MKTP.PP.KD", "Size of economy (GDP, PPP)", "US$"),
        ("NY.GDP.PCAP.PP.KD", "GDP per person (PPP)", "US$"),
    ]),
    ("military", "Military", [
        ("MS.MIL.XPND.CD", "Military spending", "US$"),
        ("MS.MIL.XPND.GD.ZS", "Military spending, share of GDP", "% of GDP"),
    ]),
    ("dependence", "Dependence on others", [
        ("EG.IMP.CONS.ZS", "Net energy imports (minus means it exports more)", "% of use"),
        ("NE.TRD.GNFS.ZS", "Trade, share of GDP", "% of GDP"),
    ]),
    ("stability", "Stability", [
        ("GOV_WGI_PV.EST", "Political stability (-2.5 to 2.5)", "index"),
    ]),
    ("displacement", "People forced to flee", [
        ("refugees", "Refugees from here", "people"),
        ("displaced", "Displaced inside the country", "people"),
    ]),
]
OLD_YEARS = 5  # a value this far behind the newest is shown, but not ranked against it


def build(iso3: str, tables: dict[str, dict[str, list]]) -> dict:
    """One country's profile from {metric key: {iso3: [value, year]}}."""
    return {
        **country_info(iso3),
        "domains": [
            {"key": key, "label": label, "metrics": [
                {"label": name, "unit": unit, **_standing(iso3, tables.get(table, {}))}
                for table, name, unit in metrics
            ]}
            for key, label, metrics in DOMAINS
        ],
    }


def _standing(iso3: str, table: dict[str, list]) -> dict:
    """The value, its year, and its place among current values, highest first."""
    value, year = table.get(iso3, (None, None))
    newest = max((y for _, y in table.values()), default=0)
    current = [v for v, y in table.values() if newest - y < OLD_YEARS]
    ranked = value is not None and newest - year < OLD_YEARS
    return {
        "value": value,
        "year": year,
        "rank": 1 + sum(v > value for v in current) if ranked else None,
        "of": len(current),
    }


WORLD_BANK = {
    table: Dataset(
        f"worldbank:{table}",
        (f"https://api.worldbank.org/v2/country/all/indicator/{table}?format=json&mrnev=1&per_page=400",),
        parse_worldbank,
        timedelta(days=7),
    )
    for _, _, metrics in DOMAINS
    for table, _, _ in metrics
    if "." in table  # the others come from UNHCR
}


def displaced_people(year: int) -> Dataset:
    """This year's figures, or last year's until this year's are out."""
    url = "https://api.unhcr.org/population/v1/population/?limit=1000&coo_all=true"
    return Dataset(
        "unhcr:displaced", (f"{url}&yearFrom={year - 1}&yearTo={year}",), parse_unhcr, timedelta(days=7)
    )
