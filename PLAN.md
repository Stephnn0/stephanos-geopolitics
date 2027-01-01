# Geopolitical Tracker Implementation Plan

> **For agentic workers:** implement this plan task by task. Steps use checkbox (`- [ ]`) syntax. If the superpowers plugin is installed, use superpowers:executing-plans or superpowers:subagent-driven-development.

**Goal:** A local app with an interactive world map that shows how tense each country is right now, and explains why when you click it.

**Architecture:** A Python backend downloads GDELT's 15-minute event files, filters them, stores them in SQLite, and serves aggregates over a small JSON API. A React + MapLibre frontend draws the map and panels. One process on `127.0.0.1` serves both. No accounts, API keys or cloud services.

**Tech stack:** Python 3.12, uv, FastAPI, httpx, SQLite (stdlib), pytest · Vite, React, TypeScript, MapLibre GL JS, TanStack Query, Vitest

> **Second stage (approved and built 2026-12-29):** 13 more features, in `docs/superpowers/plans/2026-12-29-advanced-geopolitics.md`.

---

# Part 1: Design

> **Changed after v1 was built (2026-12-29):** the map, its dots and "Biggest moves" were replaced by a list of countries grouped by continent, with flags, ordered by number of conflict events. Latest events show the flags of the countries involved. The layout also adapts to phones and tablets, which was a non-goal for v1. The map sections below describe the earlier version.

## What you see

```
+--------------------------------------------------------------------------+
| GEO TRACKER   [24h] 3d  7d    [x]Violence [x]Military [x]Sanctions ...   |
|                                             Updated 6 min ago  * live    |
+---------------+---------------------------------------+------------------+
| BIGGEST MOVES |                                       | COUNTRY NAME     |
| 1 Country  +12|                                       | Tension 58  (+9) |
| 2 Country   +9|          WORLD MAP                    | [bars: mix]      |
| 3 Country   +7|   countries shaded by tension         |                  |
|               |   dots = located events               | Headlines        |
| LATEST EVENTS |   hover = name + score                | Top events       |
| 14:15 ...     |   click = open country panel          | Relations        |
| 14:15 ...     |                                       | Key facts        |
+---------------+---------------------------------------+------------------+
```

- **Map:** pan, zoom, hover, click. Gray means "not enough data", never "calm".
- **Country panel:** score and change, event mix, headlines, top events with source links, most hostile and most cooperative counterparts, key facts.
- **Time window:** 24h, 3d, 7d. It drives everything on screen.
- **Category filter:** affects the dots and event lists, not the score.

## Data sources

| Source | Used for | Key? | What to watch for |
|---|---|---|---|
| GDELT 2.0 event files | Events, scores, relations, dots | No | New file every 15 min. Tab-delimited despite the `.CSV` name |
| GDELT DOC 2.0 API | Headlines for a clicked country | No | Strict limit; 429s have no `Retry-After`; errors can arrive as HTTP 200 text or HTML |
| World Bank API v2 | Population, GDP, inflation, military spend | No | Annual, lags 1-2 years. Always show the year |
| Natural Earth 50m | Country shapes | No | Bundled in the repo, so the map works offline |
| GeoNames `countryInfo.txt` | Country code mapping | No | Bundled |

**Do not use the GDELT GEO 2.0 API.** It was reported returning 404 in November 2026. The event files already contain coordinates.

**Left out of v1:** ACLED (account, with access tiers), UCDP (token by email), ReliefWeb (pre-approved app name). They are good later additions and more carefully curated than GDELT.

## Tension score

A 0-100 number: how much of a country's recent geopolitical coverage is about conflict.

```
weight(event)  = min(num_mentions, 100)
m4 = sum of weights where quad_class = 4   (material conflict)
m3 = sum of weights where quad_class = 3   (verbal conflict)
total = sum of all weights

score = 100 * (m4 + 0.35 * m3) / (total + 50)     rounded to 1 decimal
score = null when the country has fewer than 10 events in the window
change = score - score of the previous window of equal length (null if either is null)
```

It uses a share rather than a count because raw counts just rank countries by media attention. The cap stops one viral story dominating, and the `+ 50` damps thinly covered countries. The constants are starting points: keep them together in `scoring.py`.

**The UI must say this is a media signal, not a risk rating.** GDELT is coded by machine from news text. It misreads some stories, counts repeats, and over-represents English and widely covered regions.

## Filtering rules (what keeps the map from being junk)

Keep a GDELT row only if all are true:

1. `IsRootEvent == 1`.
2. It is geopolitical: the two actor countries are both set and differ, **or** either actor's type is one of `GOV MIL REB OPP SEP INS UAF IGO`. Without this, ordinary crime counts as "conflict".
3. `ActionGeo_CountryCode` maps to a known country.
4. The event date is no more than 7 days before `DATEADDED`. Older rows are usually anniversaries or retrospectives.

## Non-goals for v1

Predictions, alerts, user accounts, hosting, mobile layout, AI summaries. (The second stage added forecasts, in-app signposts and the mobile layout.)

---

# Part 2: Build plan

## How to work

- Work **method by method**: do the setup and add one empty method, then fill in one method at a time. Never write several methods in one go.
- For each method: stub, failing test, implementation, passing test.
- Stop at the end of each task, show what works, and wait for my OK.
- Tests never touch the network. Use fixtures and `httpx.MockTransport`.

## Global constraints

- Server binds to `127.0.0.1:8765` only.
- All times are stored and sent as UTC ISO 8601 (`2026-12-25T12:15:00Z`). The browser converts to local time.
- Countries are identified by ISO 3166 alpha-3 everywhere after parsing. Kosovo is `XKX`.
- Retention is 14 days. First-run backfill is 2 days (192 files).
- At most 4 parallel GDELT file downloads. DOC API calls are serialized, at least 6 seconds apart.
- External links render only for `http:` and `https:` URLs, with `rel="noopener noreferrer"`.
- The map loads no external tiles, fonts or scripts.

## File map

```
geo-tracker/
  CLAUDE.md                    "How to work" + "Global constraints" from this plan
  Makefile                     setup, dev, test, run
  backend/
    pyproject.toml
    app/
      main.py                  app factory, routes, static files, background loop
      countries.py             code lookups
      gdelt.py                 download, unzip, parse, filter (no DB)
      db.py                    schema and all SQL
      ingest.py                backfill and polling
      scoring.py               score formula and constants
      headlines.py             DOC API client, throttle, cache
      facts.py                 World Bank client, cache
      data/countries.csv       iso3,iso2,fips,name
    scripts/build_reference.py generates countries.csv and countries.geojson
    tests/
  frontend/
    public/countries.geojson   properties: iso3, name
    src/
      api.ts                   typed fetch functions
      state.ts                 window, categories, selected country
      map/WorldMap.tsx  map/colors.ts
      panels/CountryPanel.tsx  panels/Sidebar.tsx  panels/TopBar.tsx
```

## Review focus

Inputs most likely to break this in real use. Each has a test in the task shown.

1. GDELT uses FIPS codes, not ISO: `CH` is China, `GM` Germany, `AU` Austria. Wrong mapping silently colors the wrong country. (Task 1)
2. The DOC API returns an error as HTTP 200 text or HTML. The panel must fall back, not crash. (Task 6)
3. The laptop sleeps for hours. On wake, missing files must be filled in, not skipped. (Task 4)
4. No internet at launch. The map must still open with stored data and a stale notice. (Task 4)
5. Country-level events all sit on one center point. They must count toward scores but not draw as dots. (Task 5)

---

### Task 1: Setup and country codes

**Files:** Makefile, CLAUDE.md, `backend/pyproject.toml`, `app/main.py`, `app/countries.py`, `scripts/build_reference.py`, `tests/test_countries.py`

**Produces:**
- `create_app() -> FastAPI`, with `GET /api/health` returning `{"status": "ok"}`
- `fips_to_iso3(code: str) -> str | None`
- `actor_to_iso3(code: str) -> str | None`
- `all_countries() -> dict[str, str]` (iso3 to name)

- [x] Create the project with uv, `git init`, and a `.gitignore` covering `data/`, `node_modules`, `dist`, `.venv`.
- [x] Copy "How to work" and "Global constraints" into CLAUDE.md.
- [x] Add the health route and a test for it.
- [x] Write `build_reference.py`:
  - `countries.csv` from GeoNames `countryInfo.txt` (`https://download.geonames.org/export/dump/countryInfo.txt`; columns ISO, ISO3, numeric, fips, name).
  - `countries.geojson` from Natural Earth `ne_50m_admin_0_countries`, keeping only `iso3` and `name`.
  - Shape `iso3` = `ISO_A3_EH`, or `ADM0_A3` when that is `-99`; then `KOS` becomes `XKX`. Plain `ISO_A3` is `-99` for France and Norway.
- [x] Run it once and commit the output.
- [x] Failing tests, then implement each lookup:

```python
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
```

- [x] `make test` passes. Commit.

### Task 2: Parse GDELT files

**Files:** `app/gdelt.py`, `tests/test_gdelt.py`

**Produces:**
- `Event` (frozen dataclass): `id: int, added_at: datetime, event_date: date, iso3: str, actor1: str, actor2: str, actor1_iso3: str | None, actor2_iso3: str | None, event_code: str, category: str, quad_class: int, goldstein: float, mentions: int, tone: float, place: str, lat: float | None, lon: float | None, precise: bool, url: str`
- `category_for(root_code: str) -> str`
- `is_geopolitical(row: list[str]) -> bool`
- `parse_row(row: list[str]) -> Event | None`
- `parse_zip(data: bytes) -> list[Event]`

Zero-based columns (61 total; check against the GDELT Event Codebook V2.0):

| Index | Field | Index | Field |
|---|---|---|---|
| 0 | GLOBALEVENTID | 29 | QuadClass |
| 1 | SQLDATE | 30 | GoldsteinScale |
| 6 / 16 | Actor 1 / 2 name | 31 | NumMentions |
| 7 / 17 | Actor 1 / 2 country | 34 | AvgTone |
| 12 / 22 | Actor 1 / 2 type | 51, 52, 53 | ActionGeo type, name, FIPS |
| 25 | IsRootEvent | 56, 57 | ActionGeo lat, lon |
| 26 / 28 | EventCode / root code | 59, 60 | DATEADDED, SOURCEURL |

Categories by root code: `01-08` cooperation · `09-13` tension · `14` protest · `15` military · `16-17` sanctions · `18-20` violence.
UI labels: Diplomacy, Political tension, Protest, Military posture, Sanctions & pressure, Violence.

- [x] Add a `make_row(**overrides)` test helper that returns a valid 61-column row for a cross-border event.
- [x] Failing tests, then implement one function at a time:
  - `category_for` maps `"04"`, `"13"`, `"14"`, `"15"`, `"17"`, `"19"` to the six categories in order.
  - `is_geopolitical` is true for `USA`/`CHN` actors with no types; true for a single `GOV` actor; false for one country with types `COP` and `CVL`.
  - `parse_row` returns `None` when the root flag is 0, the FIPS code is unknown, the row has 60 columns, or the event is 8 days old. It keeps one 7 days old.
  - `precise` is false when ActionGeo type is `1` (country level), true otherwise.
  - Blank coordinates give `lat is None`, not an exception.
  - `parse_zip` reads tab-delimited UTF-8 with `errors="replace"` and `csv.QUOTE_NONE`; one malformed row does not lose the others.
- [x] Commit.

### Task 3: Storage and scoring

**Files:** `app/db.py`, `app/scoring.py`, `tests/test_db.py`, `tests/test_scoring.py`

**Consumes:** `Event`

**Produces:**
- `connect(path: Path) -> sqlite3.Connection` (WAL mode, creates schema)
- `save_file(conn, stamp: str, events: list[Event]) -> int` (events and file marker in one transaction)
- `processed_stamps(conn) -> set[str]`
- `prune(conn, now: datetime, days: int = 14) -> int`
- `tension_score(m3: float, m4: float, total: float, n: int) -> float | None`

Schema: `events` (Event fields, `id` primary key, `INSERT OR IGNORE`), `files(stamp primary key, loaded_at)`, `cache(key primary key, value, fetched_at)`. Indexes on `(added_at, iso3)` and `(iso3, added_at)`.

- [x] Failing tests, then implement:

```python
def test_score():
    assert tension_score(m3=100, m4=100, total=350, n=40) == 33.8

def test_score_needs_ten_events():
    assert tension_score(m3=0, m4=500, total=500, n=9) is None

def test_all_cooperation_is_zero():
    assert tension_score(m3=0, m4=0, total=400, n=30) == 0.0
```

- [x] `save_file` twice with the same data leaves the event count unchanged.
- [x] `prune` removes an event 15 days old, keeps one 13 days old, and also prunes `files`.
- [x] Commit.

### Task 4: Download and stay up to date

**Files:** `app/ingest.py`, `tests/test_ingest.py`

**Consumes:** `parse_zip`, `save_file`, `processed_stamps`, `prune`

**Produces:**
- `latest_stamp(client: httpx.AsyncClient) -> str`
- `wanted_stamps(latest: str, have: set[str], hours: int) -> list[str]` (newest first)
- `fetch_file(client, stamp: str) -> list[Event] | None` (`None` on 404)
- `sync(conn, client) -> SyncStatus`
- `run_forever(conn, client) -> None`
- `SyncStatus`: `last_success: datetime | None, last_error: str | None, files_loaded: int, files_total: int`

URLs:
- `https://data.gdeltproject.org/gdeltv2/lastupdate.txt` (three lines of `size checksum url`; use the one ending `.export.CSV.zip`)
- `https://data.gdeltproject.org/gdeltv2/{YYYYMMDDHHMMSS}.export.CSV.zip`
- (Plain `http://` now answers 301 to `https://`; found in the Task 4 manual check.)

- [x] Failing tests, then implement:
  - `wanted_stamps("20261225121500", set(), 1)` returns `["20261225121500", "20261225120000", "20261225114500", "20261225113000"]`.
  - Stamps already loaded are skipped.
  - **Sleep gap:** with data up to 6 hours ago, `sync` requests exactly the 24 missing files.
  - **Offline:** on a connection error, `sync` returns with `last_error` set, raises nothing, and leaves existing data untouched.
  - A 404 on one file does not stop the others, and that file is retried on the next sync until it is 24 hours old.
  - A corrupt zip is logged and not marked as processed.
- [x] `run_forever`: `sync`, `prune`, sleep 5 minutes, repeat. Every sync looks back 48 hours, which covers both backfill and gaps.
- [x] Start it from the app's lifespan as a background task, so the UI opens immediately during backfill. Keep blocking DB and parsing work off the event loop with `asyncio.to_thread`.
- [x] Manual check: run for 3 minutes and confirm real rows with `sqlite3`.
- [x] Commit.

### Task 5: Map and country API

**Files:** `app/db.py`, `app/main.py`, `tests/test_api.py`

**Consumes:** `tension_score`, `SyncStatus`

**Produces** (`window` is `24h`, `3d` or `7d`; anything else is a 422):

| Route | Returns |
|---|---|
| `GET /api/status` | `SyncStatus` fields plus `coverage_hours` |
| `GET /api/countries?window=` | `[{iso3, name, score, change, events}]` for **every** country |
| `GET /api/country/{iso3}?window=` | `{iso3, name, score, change, events, mix: {category: count}, top_events: Event[15], hostile: Pair[5], friendly: Pair[5]}` |
| `GET /api/events?window=&categories=&limit=` | `[{id, added_at, iso3, category, actor1, actor2, place, lat, lon, mentions, url}]`, precise only, by mentions, limit at most 2000 |
| `GET /api/feed?categories=&limit=30` | Latest events, newest first |

`Pair` = `{iso3, name, events, avg_goldstein}`, from events where this country is one actor and another country is the other. Needs at least 5 events. Negative averages are hostile, positive friendly.

- [x] Failing tests against a seeded temporary database, then implement one route at a time:
  - A country with no events is returned with `score: null, events: 0`.
  - `change` is `null` when `coverage_hours` is less than twice the window.
  - Pairs count both directions (A to B and B to A).
  - **Center points:** a `precise = false` event is absent from `/api/events` but counted in `/api/countries`.
  - `/api/country/ZZZ` is a 404.
  - The same `url` appears at most once in `top_events`, since one article often yields several events.
- [x] `/api/countries` responds in under 300 ms with 700,000 synthetic rows. If not, add an hourly aggregate table.
- [x] Commit.

### Task 6: Headlines and key facts

**Files:** `app/headlines.py`, `app/facts.py`, `tests/test_headlines.py`, `tests/test_facts.py`

**Produces:**
- `get_headlines(iso3: str) -> Headlines`, served at `GET /api/country/{iso3}/headlines` as `{status: "ok" | "unavailable", fetched_at, articles: [{title, url, domain, seen_at}]}`
- `get_facts(iso3: str) -> list[Fact]`, served at `GET /api/country/{iso3}/facts` as `[{label, value, unit, year}]`

**Headlines:** `https://api.gdeltproject.org/api/v2/doc/doc` with `mode=artlist&format=json&maxrecords=25&timespan=3d&sort=hybridrel` and query `"{name}" (government OR military OR sanctions OR diplomacy OR conflict) sourcelang:english`.

- [x] Failing tests, then implement:
  - Two quick calls for different countries are at least 6 seconds apart (inject a fake clock).
  - A second call for the same country within 30 minutes uses the cache.
  - **HTTP 200 with a text or HTML body** gives `status: "unavailable"`, or the cached copy if there is one.
  - After a 429, no further calls for 60 seconds, doubling up to 15 minutes.
  - Duplicate titles are removed, ignoring case.

**Facts:** `https://api.worldbank.org/v2/country/all/indicator/{id}?format=json&mrnev=1&per_page=400`, one request per indicator, cached 7 days.

| Indicator | Label |
|---|---|
| `SP.POP.TOTL` | Population |
| `NY.GDP.MKTP.CD` | GDP (US$) |
| `FP.CPI.TOTL.ZG` | Inflation (%) |
| `MS.MIL.XPND.GD.ZS` | Military spending (% of GDP) |

- [x] Failing tests, then implement: the year is always present, and a country missing from the response (Taiwan, for example) gives an empty list, not an error.
- [x] Commit.

### Task 7: The map

**Files:** `frontend/` scaffold, `src/api.ts`, `src/state.ts`, `src/map/WorldMap.tsx`, `src/map/colors.ts`, `src/panels/TopBar.tsx`

**Consumes:** `/api/countries`, `/api/status`

**Produces:**
- `colorFor(score: number | null): string`
- `useTracker()` returning `{window, setWindow, categories, toggleCategory, selected, select}`

Dark theme. Score bands: 0-15, 15-30, 30-45, 45-60, 60+, in a single-hue ramp from muted to bright, so it reads for color-blind users. `null` is a hatched or flat gray outside the ramp.

- [x] Scaffold Vite React TS, and proxy `/api` to port 8765 in dev.
- [x] Test `colorFor`: `null` is the no-data color, `0` is not; `15` falls in the second band; `100` is in the last.
- [x] Render an empty `WorldMap` with a MapLibre style containing only a background and the bundled GeoJSON.
- [x] Color countries with `setFeatureState` keyed by `iso3` (`promoteId: "iso3"`), so updates do not reload the shapes.
- [x] Hover outline and a tooltip with name, score and change. Click selects; clicking the ocean or pressing Esc clears.
- [x] Legend with the bands, "Not enough data", and "Share of news coverage about conflict. Not a risk rating."
- [x] Top bar: window buttons, and "Updated N min ago" refreshed every 60 seconds.
- [x] Check in the browser that China, Germany, Australia and Austria each show their own name and score. Commit.

### Task 8: Country panel

**Files:** `src/panels/CountryPanel.tsx`, `src/panels/CountryPanel.test.tsx`

**Consumes:** `/api/country/{iso3}` and its `/headlines` and `/facts` routes

- [x] Build one section at a time, in this order: header with score and change, category mix bars, headlines, top events, relations, key facts.
- [x] Each section loads on its own, so slow headlines never block the rest.
- [x] Event text is `{actor1} → {actor2}: {category label}, {place}`, with "Unknown" for a missing actor, plus the source domain as a link.
- [x] Tests:
  - A null score shows "Not enough data", not `0`.
  - Unavailable headlines show "Headlines are unavailable right now. Source links below still work."
  - A `javascript:` URL renders as plain text.
  - Switching quickly from country A to B never shows A's data under B's name.
- [x] Commit.

### Task 9: Dots, filters and sidebar

**Files:** `src/map/WorldMap.tsx`, `src/panels/Sidebar.tsx`, `src/panels/TopBar.tsx`

**Consumes:** `/api/events`, `/api/feed`, `/api/countries`

- [x] Clustered event dots, colored by category, sized by mentions. Clicking a cluster zooms in; clicking a dot shows a popup with a source link.
- [x] Category toggles apply to dots and feed. With all off, show "No categories selected", not every event.
- [x] "Biggest moves": top 10 countries by absolute `change`, needing at least 30 events. While history is too short, show "Needs N more hours of history".
- [x] "Latest events" feed. Clicking an item selects its country and flies there.
- [x] Country search box (type, Enter, fly there). Small states are hard to click.
- [x] Commit.

### Task 10: One command to run

**Files:** Makefile, `app/main.py`, README.md

- [x] FastAPI serves `frontend/dist` at `/`. `make run` builds if needed, starts the server and opens the browser.
- [x] First launch: a banner reading "Loading history: 40 of 192 files", while the map fills in.
- [x] Offline: "Offline. Showing data from {time}."
- [x] README: how to install and run, how the score works, its limits, and credits for GDELT, World Bank, Natural Earth and GeoNames.
- [x] README notes that borders come from Natural Earth, which draws de facto control, and are not a statement on disputed territory.

**Done when:**
- [x] `make setup && make run` works from a fresh clone.
- [x] The map opens within 3 seconds and shows its first scores within 2 minutes.
- [x] With Wi-Fi off, a restart still shows the last data.
- [x] After 30 minutes running, new events have appeared without a refresh.
- [x] `make test` passes.

---

## Third stage: eight building blocks

The app is organised by what geopolitics is made of: geography, political power, economics, security, resources, technology, history and relationships (`frontend/src/blocks.ts`).

- [x] The path's modules are the eight blocks, between an introduction and practice. Each has lessons and tools.
- [x] A page for every country: form of government, up to five top politicians, founding, history, all eight blocks.
- [x] Leaders come from Wikidata and CIA World Leaders. The newer wins for each post. Never from the Factbook, which is frozen.
- [x] Rankings: all countries on one figure at a time. No total score.

## Fourth stage: sources and reporters

- [x] GDELT's article files (GKG) give the headline and authors of each story in the app. No news website is contacted.
- [x] `app/bylines.py` turns the author field into people; agencies, desks and logins are dropped.
- [x] Daily counts per website and per reporter, kept 400 days.
- [x] Names from Wikidata, logos through DuckDuckGo, both looked up once by the server and stored.
- [x] The Sources panel in World: websites, reporters and datasets.

## Fifth stage: one phone layout, and clear numbers

- [x] One phone-style layout that fills the whole window, with more columns when there is room, and the sections always in a bottom bar. Today comes first.
- [x] Path is now called Learning.
- [x] Every event is blue (good news, cooperation) or red (bad news, conflict), and says so in words.
- [x] Tension has four named levels, and each country shows its bad and good counts.
- [x] Today has an Explained tab.

## Sixth stage: a clearer Today, dark blue

- [x] Today opens with the top five countries for good news, bad news and both. View and period are in one menu.
- [x] The watchlist moved to the Notebook. Unusual today was removed from the page; its signpost stays.
- [x] Dark blue and gray colours. Flags are drawings from the `flag-icons` package, stored in the app.

## Seventh stage: the past since 2020

- [x] One day a week since January 2020, with every event counted and each country's 100 main events a year kept with their source.
- [x] People named in the news, per country: by week in the archive, by day from now on.
- [x] Each country page shows tension by month, and a year at a time.

GDELT published nothing for some days in June 2025, so those weeks are empty.

## Eighth stage: the globe

- [x] The app opens on a 3D globe (`frontend/src/globe/`), drawn on a canvas with `d3-geo` from the bundled `countries.geojson`. Neighbours never share a color.
- [x] Pointing shows the flag, capital and leaders; a click opens the country's page.
- [x] Today and Countries became one section, Globe. Their lists open in a modal from the buttons on the right (`frontend/src/sections/Home.tsx`).

## Ninth stage: the news beside the globe

- [x] Down the left of the globe: the last refresh, a refresh button (`POST /api/refresh`), the amount of news, and the top 3 stories (`backend/app/top.py`).
- [x] Each story keeps a short description, read from its own page (`backend/app/summaries.py`). Only public addresses are asked, a page that gives nothing is left alone for a day, and descriptions go when their events do.
- [x] A country's page and its news open in a modal over the globe, like the lists.
- [x] Both became one modal with 13 tabs (`frontend/src/country/tabs.ts`): five about the news, eight for the building blocks. A tab asks for its data only when it is opened.

## Tenth stage: political power, drawn

- [x] `backend/scripts/government.py` turns the Factbook's text on each government into parts (offices, chambers, parties, courts, who chooses whom), stored as `system` in `factbook.json` without names. Corrections by hand are listed at its top.
- [x] `frontend/src/country/power/` draws them for 12 kinds of system: `model.ts` decides the parts and links, `route.ts` the lines. Narrow screens stack the parts and say the links in words.

## Eleventh stage: filters on the globe

- [x] The Learning and Notebook sections were removed. Signposts stay, and those that came true open over the globe. The tables and routes for the person's own notes stay too, unused by the page.
- [x] `GET /api/traits` gives each country's groups (`TRAITS` in `backend/app/factbook.py`). `frontend/src/globe/filters.ts` lists the filters; the panel, counts, colors and combining work from that list, so a new filter is one entry there, and one in `TRAITS` if it needs new data.
- [x] First two filters: political system, and federal or unitary.

## Twelfth stage: news around the world

- [x] `GET /api/around` (`backend/app/around.py`) gives each country one headlined story of the last 24 hours, none twice.
- [x] `frontend/src/globe/Tour.tsx` shows them one by one in the lower left corner, and the globe turns along. It stops when paused, read, covered or out of view.

## Thirteenth stage: where the resources are

- [x] `backend/scripts/build_resources.py` (`make resources`) joins five public lists into `backend/app/data/resources.json`: power plants, working nuclear plants, data centers, mineral deposits, and oil and gas fields. `GET /api/country/{iso3}/resources` serves one country.
- [x] `frontend/src/country/resources/` shows them in the Resources tab: counts that switch the marks on and off, a map to move and zoom, the largest plants and the main minerals. A new kind is one entry in `KINDS` on each side.

## Fourteenth stage: the globe is the center

- [x] The bottom bar is gone. A menu, top left, leads to Compare, Two countries, Sources (all over the globe) and the history maps.
- [x] Rankings color the globe (`frontend/src/globe/ranking.ts`, `RankingPanel.tsx`), and filters narrow them.
- [x] The World section was removed, with the global risk index and the straits, also from the server.

## Fifteenth stage: a country's page in categories

- [x] Group the 13 tabs into a few categories, each with its own parts, and cut the explanations that are not needed.
- [x] Photos of leaders and people in the news, with their licences.

## Sixteenth stage: a country's page in pictures

One task each. Text facts move behind the pictures.

- [x] Geography: a map with cities, neighbours and terrain.
- [x] Economics: charts over the years.
- [x] Security: charts of spending, conflict news and the forecast.
- [x] Technology: the largest technology companies, and charts.
- [x] History: a timeline with the main events and their dates.

## Next: predictions

Designed in [docs/predictions.md](docs/predictions.md), not started.

## Later ideas

1. A daily written brief per country from an LLM, citing the stored events.
2. UCDP or ACLED as a second, curated conflict layer.
3. Relationship arcs between countries on the map.
4. A time slider that replays the past 14 days.
5. Watchlist with desktop notifications.
