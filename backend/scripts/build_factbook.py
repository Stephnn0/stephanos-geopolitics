"""Make app/data/factbook.json. Needs network; run rarely via `make factbook`.

The Factbook was a US government work, so it is in the public domain. It closed in 2026; this
reads a copy of its last edition. Names of office holders are left out on purpose: they go stale.
"""

from __future__ import annotations

import html
import io
import json
import re
import tarfile
import unicodedata
from concurrent.futures import ThreadPoolExecutor

import httpx

from app.countries import fips_to_iso3
from app.factbook import BLOCKS, PATH
from scripts.government import build_government

COPY = "https://github.com/factbook/factbook.json/archive/refs/heads/master.tar.gz"
LEADERS = "https://www.cia.gov/resources/world-leaders/page-data"
LEADERS_INDEX = f"{LEADERS}/sq/d/3338022342.json"  # the list behind their "all governments" page

# block -> (label, path in the Factbook). "*" is the first entry: the newest year.
FIELDS: dict[str, list[tuple[str, str]]] = {
    "geography": [
        ("Location", "Geography/Location"),
        ("Total area", "Geography/Area/total"),
        ("Neighbours", "Geography/Land boundaries/border countries"),
        ("Coastline", "Geography/Coastline"),
        ("Terrain", "Geography/Terrain"),
        ("Climate", "Geography/Climate"),
        ("Highest point", "Geography/Elevation/highest point"),
        ("Where people live", "Geography/Population distribution"),
        ("Natural hazards", "Geography/Natural hazards"),
        ("Worth knowing", "Geography/Geography - note"),
    ],
    "power": [
        ("Form of government", "Government/Government type"),
        ("Constitution", "Government/Constitution/history"),
        ("How the leader is chosen", "Government/Executive branch/election/appointment process"),
        ("Next election for leader", "Government/Executive branch/expected date of next election"),
        ("Parliament", "Government/Legislative branch/legislature name"),
        ("Chambers", "Government/Legislative branch/legislative structure"),
        ("Legal system", "Government/Legal system"),
        ("Highest court", "Government/Judicial branch/highest court(s)"),
        ("Who can vote", "Government/Suffrage"),
        ("Regions", "Government/Administrative divisions"),
        ("Status", "Government/Dependency status"),
    ],
    "economics": [
        ("Overview", "Economy/Economic overview"),
        ("Industries", "Economy/Industries"),
        ("Farm products", "Economy/Agricultural products"),
        ("Sells", "Economy/Exports - commodities"),
        ("Sells to", "Economy/Exports - partners"),
        ("Buys", "Economy/Imports - commodities"),
        ("Buys from", "Economy/Imports - partners"),
        ("Unemployment", "Economy/Unemployment rate/*"),
        ("Below the poverty line", "Economy/Population below poverty line"),
        ("Public debt", "Economy/Public debt/*"),
    ],
    "security": [
        ("Forces", "Military and Security/Military and security forces"),
        ("People in uniform", "Military and Security/Military and security service personnel strengths"),
        ("Military spending", "Military and Security/Military expenditures/*"),
        ("Service", "Military and Security/Military service age and obligation"),
        ("Equipment", "Military and Security/Military equipment inventories and acquisitions"),
        ("Troops abroad", "Military and Security/Military deployments"),
        ("Terrorist groups present", "Terrorism/Terrorist group(s)"),
        ("Background", "Military and Security/Military - note"),
    ],
    "resources": [
        ("Natural resources", "Geography/Natural resources"),
        ("Farmland", "Geography/Land use/agricultural land"),
        ("Forest", "Geography/Land use/forest"),
        ("Fresh water", "Environment/Total renewable water resources"),
        ("Electricity from fossil fuels", "Energy/Electricity generation sources/fossil fuels"),
        ("From hydropower", "Energy/Electricity generation sources/hydroelectricity"),
        ("From nuclear", "Energy/Electricity generation sources/nuclear"),
        ("From solar", "Energy/Electricity generation sources/solar"),
        ("From wind", "Energy/Electricity generation sources/wind"),
        ("Oil reserves", "Energy/Petroleum/crude oil estimated reserves"),
        ("Oil production", "Energy/Petroleum/total petroleum production"),
        ("Gas reserves", "Energy/Natural gas/proven reserves"),
        ("Gas production", "Energy/Natural gas/production"),
        ("Coal production", "Energy/Coal/production"),
        ("Environmental problems", "Environment/Environmental issues"),
    ],
    "technology": [
        ("Internet users", "Communications/Internet users/percent of population"),
        ("Fixed broadband", "Communications/Broadband - fixed subscriptions/total"),
        ("Mobile phones", "Communications/Telephones - mobile cellular/total subscriptions"),
        ("People with electricity", "Energy/Electricity access/electrification - total population"),
        ("Nuclear power", "Energy/Nuclear energy/Number of operational nuclear reactors"),
        ("Space agency", "Space/Space agency/agencies"),
        ("Space programme", "Space/Space program overview"),
        ("Space milestones", "Space/Key space-program milestones"),
    ],
    "history": [
        ("Founded", "Government/Independence"),
        ("Earlier names", "Government/Country name/former"),
        ("Where the name comes from", "Government/Country name/etymology"),
        ("National day", "Government/National holiday"),
        ("The flag", "Government/Flag"),
        ("Symbols", "Government/National symbol(s)"),
        ("Heritage sites", "Government/National heritage/selected World Heritage Site locales"),
    ],
    "relations": [
        ("Member of", "Government/International organization participation"),
        ("International courts", "Government/International law organization participation"),
        ("Peoples", "People and Society/Ethnic groups"),
        ("Languages", "People and Society/Languages/Languages"),
        ("Religions", "People and Society/Religions"),
        ("Refugees here", "Transnational Issues/Refugees and internally displaced persons/refugees"),
    ],
}


def clean(text: str) -> str:
    """The Factbook's HTML as plain text, one paragraph a line."""
    text = re.sub(r"</?(?:p|br|div|li|ul)\b[^>]*>", "\n", text)
    text = html.unescape(re.sub(r"</?[a-zA-Z][^>]*>", "", text)).replace("\xa0", " ")
    lines = (re.sub(r"\s+", " ", line).strip() for line in text.split("\n"))
    return "\n".join(line for line in lines if line)


def field(raw: dict, path: str) -> str:
    """The text at a path. Keys can contain "/", so the longest match wins."""
    node, rest = raw, path
    while rest:
        if not isinstance(node, dict):
            return ""
        keys = {k.strip(): v for k, v in node.items()}
        if rest == "*":
            node, rest = next(iter(keys.values()), {}), ""
            break
        match = max((k for k in keys if rest == k or rest.startswith(k + "/")), key=len, default=None)
        if match is None:
            return ""
        node, rest = keys[match], rest[len(match) + 1 :]
    return clean(node.get("text", "")) if isinstance(node, dict) else ""


def build_country(raw: dict, iso3: str = "") -> dict:
    name = "Government/Country name"
    return {
        "long_name": next(
            (t for k in ("conventional long form", "conventional short form")
             if (t := field(raw, f"{name}/{k}")) and t != "none"), ""
        ),
        "government": field(raw, "Government/Government type").split("\n")[0],
        "capital": re.split(r"[;\n]", field(raw, "Government/Capital/name"))[0].strip(),
        "founded": field(raw, "Government/Independence").split("\n")[0],
        "background": field(raw, "Introduction/Background"),
        "blocks": {
            block: [[label, text] for label, path in FIELDS[block] if (text := field(raw, path)) not in ("", "none", "NA", "unknown", "n/a")]
            for block in BLOCKS
        },
        "system": build_government(iso3, lambda path: field(raw, f"Government/{path}")),
    }


def slug(country: str) -> str:
    """The name of a country's page in the World Leaders directory."""
    text = unicodedata.normalize("NFKD", country).encode("ascii", "ignore").decode().lower().replace("'", "")
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def leaders_pages(http: httpx.Client) -> dict[str, str]:
    """iso3 -> page name. Each page says which country code it is for."""
    nodes = http.get(LEADERS_INDEX).raise_for_status().json()["data"]["leaders"]["nodes"]

    def code(page: str) -> tuple[str | None, str]:
        body = http.get(f"{LEADERS}/foreign-governments/{page}/page-data.json").raise_for_status().json()
        return fips_to_iso3(body["result"]["data"]["page"]["code"]), page

    with ThreadPoolExecutor(4) as pool:
        return {iso3: page for iso3, page in pool.map(code, [slug(n["country"]) for n in nodes]) if iso3}


def main() -> None:
    with httpx.Client(timeout=60, follow_redirects=True, headers={"User-Agent": "geo-tracker/0.1 (local app)"}) as http:
        pages = leaders_pages(http)
        archive = http.get(COPY).raise_for_status().content
    found = {}
    with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
        for member in tar:
            code = re.search(r"/([a-z]{2})\.json$", member.name)
            iso3 = fips_to_iso3(code[1]) if code else None
            if iso3 and (iso3 != "PSE" or code[1] == "we"):  # Gaza has its own page; the West Bank's is fuller
                found[iso3] = build_country(json.load(tar.extractfile(member)), iso3) | {"leaders_page": pages.get(iso3)}
    PATH.write_text(json.dumps(dict(sorted(found.items())), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(found)} countries, {sum(1 for c in found.values() if c['leaders_page'])} with leaders, {PATH.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
