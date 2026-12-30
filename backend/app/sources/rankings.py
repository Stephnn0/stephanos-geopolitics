"""All countries on one figure at a time, grouped by building block. Never one total score."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import timedelta

from app.countries import country_info
from app.datasets import Dataset
from app.sources.profile import OLD_YEARS, parse_worldbank


@dataclass(frozen=True)
class Metric:
    key: str
    block: str
    label: str
    unit: str
    indicator: str  # World Bank id

    @property
    def dataset(self) -> Dataset:
        url = f"https://api.worldbank.org/v2/country/all/indicator/{self.indicator}?format=json&mrnev=1&per_page=400"
        return Dataset(f"worldbank:{self.indicator}", (url,), parse_worldbank, timedelta(days=7))


METRICS = [
    Metric("area", "geography", "Size", "km²", "AG.SRF.TOTL.K2"),
    Metric("population", "geography", "Population", "people", "SP.POP.TOTL"),
    Metric("voice", "power", "Say in choosing the government", "index", "GOV_WGI_VA.EST"),
    Metric("effectiveness", "power", "Government that works", "index", "GOV_WGI_GE.EST"),
    Metric("corruption", "power", "Control of corruption", "index", "GOV_WGI_CC.EST"),
    Metric("gdp", "economics", "Size of economy (PPP)", "US$", "NY.GDP.MKTP.PP.KD"),
    Metric("gdp-person", "economics", "Economy per person (PPP)", "US$", "NY.GDP.PCAP.PP.KD"),
    Metric("trade", "economics", "Trade, share of economy", "% of GDP", "NE.TRD.GNFS.ZS"),
    Metric("military", "security", "Military spending", "US$", "MS.MIL.XPND.CD"),
    Metric("military-share", "security", "Military spending, share of economy", "% of GDP", "MS.MIL.XPND.GD.ZS"),
    Metric("stability", "security", "Political stability", "index", "GOV_WGI_PV.EST"),
    Metric("rents", "resources", "Income from natural resources", "% of GDP", "NY.GDP.TOTL.RT.ZS"),
    Metric("energy-imports", "resources", "Energy bought from abroad", "% of use", "EG.IMP.CONS.ZS"),
    Metric("water", "resources", "Fresh water per person", "m³", "ER.H2O.INTR.PC"),
    Metric("internet", "technology", "People online", "% of people", "IT.NET.USER.ZS"),
    Metric("research", "technology", "Research spending", "% of GDP", "GB.XPD.RSDV.GD.ZS"),
    Metric("patents", "technology", "Patents filed by residents", "patents a year", "IP.PAT.RESD"),
    Metric("high-tech", "technology", "High-tech share of factory exports", "% of exports", "TX.VAL.TECH.MF.ZS"),
    Metric("refugees", "relations", "Refugees taken in", "people", "SM.POP.RHCR.EA"),
    Metric("aid", "relations", "Aid received, share of income", "% of income", "DT.ODA.ODAT.GN.ZS"),
]


def rank(table: dict[str, list]) -> list[dict]:
    """Highest first; equal values share a place. Values far behind the newest are left out."""
    newest = max((year for _, year in table.values()), default=0)
    current = {c: v for c, v in table.items() if newest - v[1] < OLD_YEARS}
    rows = [
        {**country_info(c), "value": value, "year": year, "rank": 1 + sum(v > value for v, _ in current.values())}
        for c, (value, year) in current.items()
    ]
    return sorted(rows, key=lambda r: (-r["value"], r["name"]))
