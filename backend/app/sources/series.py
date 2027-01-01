"""The yearly figures of one country since 2000, from the World Bank, in one request."""

from __future__ import annotations

import json
from datetime import timedelta

from app.datasets import Dataset

FIRST_YEAR = 2000
FIGURES = {
    "people": "SP.POP.TOTL", "urban": "SP.URB.TOTL.IN.ZS", "life": "SP.DYN.LE00.IN",
    "gdp": "NY.GDP.MKTP.CD", "gdp_each": "NY.GDP.PCAP.CD", "growth": "NY.GDP.MKTP.KD.ZG", "inflation": "FP.CPI.TOTL.ZG",
    "jobless": "SL.UEM.TOTL.ZS", "exports": "NE.EXP.GNFS.ZS", "imports": "NE.IMP.GNFS.ZS",
    "farming": "NV.AGR.TOTL.ZS", "industry": "NV.IND.TOTL.ZS", "services": "NV.SRV.TOTL.ZS",
    "military": "MS.MIL.XPND.CD", "military_share": "MS.MIL.XPND.GD.ZS", "troops": "MS.MIL.TOTL.P1", "murders": "VC.IHR.PSRC.P5",
    "online": "IT.NET.USER.ZS", "research": "GB.XPD.RSDV.GD.ZS", "high_tech": "TX.VAL.TECH.MF.ZS", "patents": "IP.PAT.RESD",
}
URL = "https://api.worldbank.org/v2/country/{}/indicator/{}?source=2&format=json&per_page=2000&date={}:2100"
UNKNOWN = "120"  # the bank's code for a country it does not list, such as Taiwan


def parse(bodies: list[bytes]) -> dict:
    """The years, and each figure as one value a year. A missing year is None; a figure without any is left out."""
    reply = json.loads(bodies[0])
    if len(reply) == 1 and reply[0].get("message", [{}])[0].get("id") == UNKNOWN:
        return {"years": [], "figures": {}}
    names = {code: name for name, code in FIGURES.items()}
    found: dict[str, dict[int, float]] = {}
    for row in reply[1] or []:
        if row["value"] is not None:
            found.setdefault(names[row["indicator"]["id"]], {})[int(row["date"])] = row["value"]
    if not found:
        return {"years": [], "figures": {}}
    years = list(range(FIRST_YEAR, max(max(v) for v in found.values()) + 1))
    return {"years": years, "figures": {name: [found[name].get(y) for y in years] for name in FIGURES if name in found}}


def series_of(iso3: str) -> Dataset:
    return Dataset(f"series:{iso3}", (URL.format(iso3, ";".join(FIGURES.values()), FIRST_YEAR),), parse, timedelta(days=30))
