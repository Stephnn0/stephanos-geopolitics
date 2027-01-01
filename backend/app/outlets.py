"""Names and logos of the websites behind the news, looked up once and kept."""

from __future__ import annotations

import logging
import re
import sqlite3
from datetime import UTC, datetime, timedelta

import httpx

from app.db import iso_utc
from app.stored import company_sites

log = logging.getLogger(__name__)

SPARQL = "https://query.wikidata.org/sparql"
ICONS = "https://icons.duckduckgo.com/ip3/{}.ico"
BATCH, BATCHES = 40, 8  # sites a question, and questions a round
LARGEST = 200_000  # bytes
KEEP_LOGO = timedelta(days=60)
KEEP_MISSING = timedelta(days=7)  # a site without a logo is asked about again
DOMAIN = re.compile(r"[a-z0-9-]+(\.[a-z0-9-]+)+")

# Everything the app reads besides news websites. `domain` is where the logo comes from.
DATA_SOURCES = [
    {"name": name, "domain": domain, "url": url, "gives": gives}
    for name, domain, url, gives in [
        ("GDELT Project", "gdeltproject.org", "https://www.gdeltproject.org/", "Events, headlines and reporter names"),
        ("World Bank", "worldbank.org", "https://data.worldbank.org/", "Key facts, yearly charts, comparisons and rankings"),
        ("CIA World Factbook and World Leaders", "cia.gov", "https://www.cia.gov/resources/world-leaders/", "Country facts and current leaders"),
        ("Wikidata", "wikidata.org", "https://www.wikidata.org/", "Current leaders, technology companies, historical events and names of news websites"),
        ("Wikipedia and Wikimedia Commons", "wikimedia.org", "https://commons.wikimedia.org/", "Photos of people"),
        ("Natural Earth", "naturalearthdata.com", "https://www.naturalearthdata.com/", "Cities, rivers, lakes, mountains and deserts"),
        ("VIEWS", "viewsforecasting.org", "https://viewsforecasting.org/", "Conflict forecasts"),
        ("US Treasury, OFAC", "treasury.gov", "https://sanctionssearch.ofac.treas.gov/", "US sanctions list"),
        ("UNHCR", "unhcr.org", "https://www.unhcr.org/refugee-statistics/", "Displaced people"),
        ("Harvard Dataverse", "harvard.edu", "https://dataverse.harvard.edu/dataset.xhtml?persistentId=doi:10.7910/DVN/LEJUQZ", "UN voting positions"),
        ("GeoNames", "geonames.org", "https://www.geonames.org/", "Country codes and continents"),
        ("Historical Basemaps", "github.com", "https://github.com/aourednik/historical-basemaps", "History maps before 1900"),
        ("CShapes, ETH Zurich", "ethz.ch", "https://icr.ethz.ch/data/cshapes/", "History maps from 1914"),
    ]
]

# Large ones whose address is written differently on Wikidata.
MORE_NAMES = {
    "aa.com.tr": "Anadolu Agency", "dailymail.com": "Daily Mail", "english.news.cn": "Xinhua", "sana.sy": "SANA",
    "presstv.co.uk": "Press TV", "article.wn.com": "World News", "aol.co.uk": "AOL UK", "en.apa.az": "APA (Azerbaijan)",
    "thesun.ng": "The Sun (Nigeria)", "news.az": "News.Az",
}

_QUERY = """SELECT ?site ?itemLabel ?links WHERE {{ VALUES ?site {{ {sites} }}
?item wdt:P856 ?site ; wikibase:sitelinks ?links .
SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en,mul" }} }}"""


def _addresses(domain: str) -> list[str]:
    """The ways an official website is written down."""
    return [f"{scheme}://{www}{domain}{end}" for scheme in ("https", "http") for www in ("www.", "") for end in ("/", "")]


async def name_outlets(conn: sqlite3.Connection, client: httpx.AsyncClient) -> None:
    """Name the busiest websites that have not been looked up. Stops at the first failure."""
    waiting = [r[0] for r in conn.execute(
        """SELECT domain FROM daily_outlet WHERE domain NOT IN (SELECT domain FROM outlet_names)
           GROUP BY domain ORDER BY SUM(n) DESC, domain LIMIT ?""", (BATCH * BATCHES,),
    ) if DOMAIN.fullmatch(r[0])]
    for i in range(0, len(waiting), BATCH):
        batch = waiting[i : i + BATCH]
        site = {address: d for d in batch for address in _addresses(d)}
        try:
            resp = await client.post(
                SPARQL, data={"query": _QUERY.format(sites=" ".join(f"<{a}>" for a in site))},
                headers={"Accept": "application/sparql-results+json"},
            )
            rows = resp.raise_for_status().json()["results"]["bindings"]
            best: dict[str, tuple[int, str]] = {}  # several items can share a site; keep the best known
            for r in rows:
                domain, name = site.get(r["site"]["value"]), r["itemLabel"]["value"]
                if domain and not re.fullmatch(r"Q\d+", name):
                    best[domain] = max(best.get(domain, (-1, "")), (int(r["links"]["value"]), name))
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
            log.warning("naming news websites failed: %r", exc)
            return
        now = iso_utc(datetime.now(UTC))
        with conn:
            conn.executemany(
                "INSERT OR REPLACE INTO outlet_names VALUES (?, ?, ?)",
                [(d, best[d][1] if d in best else None, now) for d in batch],
            )


def outlet_names(conn: sqlite3.Connection, domains: set[str]) -> dict[str, str]:
    """Domain -> name. A site without a known name goes by its address."""
    marks = ", ".join("?" * len(domains))
    known = {r[0]: r[1] for r in conn.execute(
        f"SELECT domain, name FROM outlet_names WHERE name IS NOT NULL AND domain IN ({marks})", tuple(domains)
    )}
    return {d: known.get(d) or MORE_NAMES.get(d, d) for d in domains}


def logo_type(body: bytes) -> str | None:
    """What kind of picture this is, from its first bytes. SVG is refused: it can carry scripts."""
    for start, kind in ((b"\x89PNG\r\n\x1a\n", "image/png"), (b"\x00\x00\x01\x00", "image/x-icon"),
                        (b"\xff\xd8\xff", "image/jpeg"), (b"GIF8", "image/gif")):
        if body.startswith(start):
            return kind
    return "image/webp" if body[:4] == b"RIFF" and body[8:12] == b"WEBP" else None


def known_site(conn: sqlite3.Connection, domain: str) -> bool:
    """Only websites the app shows, so no other page can use this to look up arbitrary ones."""
    if domain in company_sites() or any(s["domain"] == domain for s in DATA_SOURCES):
        return True
    return conn.execute("SELECT 1 FROM daily_outlet WHERE domain = ?1 UNION ALL SELECT 1 FROM past_events WHERE domain = ?1 LIMIT 1", (domain,)).fetchone() is not None


async def logo(conn: sqlite3.Connection, client: httpx.AsyncClient, domain: str) -> bytes | None:
    """The saved logo, else a new download. None if there is none or it cannot be reached."""
    saved = conn.execute("SELECT body, fetched_at FROM logos WHERE domain = ?", (domain,)).fetchone()
    now = datetime.now(UTC)
    old = saved["body"] if saved else None
    if saved and now - datetime.fromisoformat(saved["fetched_at"]) < (KEEP_LOGO if old else KEEP_MISSING):
        return old
    try:
        for site in (domain, f"www.{domain}"):
            resp = await client.get(ICONS.format(site), timeout=15)
            if resp.status_code != 404:
                break
    except httpx.HTTPError:
        return old
    if resp.status_code not in (200, 404):
        return old
    fits = resp.status_code == 200 and len(resp.content) <= LARGEST and logo_type(resp.content)
    body = resp.content if fits else None
    with conn:
        conn.execute("INSERT OR REPLACE INTO logos VALUES (?, ?, ?)", (domain, body, iso_utc(now)))
    return body
