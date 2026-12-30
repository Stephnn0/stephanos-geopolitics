# Advanced Geopolitics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Turn the tracker into a geopolitics workbench: 13 features that check evidence, spot change, add outside data, and support the user's own analysis.

**Architecture:** GDELT ingest stays as it is; a daily summary is kept after raw events are pruned. One `DatasetClient` downloads, parses and caches every new outside source. User-written data lives in its own tables behind write routes that refuse other websites. The UI gains four sections: Monitor (today's screen), World, Notebook, Learn.

**Tech Stack:** Existing stack, plus `xlrd>=2.0` (the GPR file is `.xls`). Charts are hand-written SVG; no chart library.

**Spec:** `docs/research/2026-12-29-geopolitics-methods.md`

## Global Constraints

Everything in `CLAUDE.md` applies, including one method at a time and stopping for approval after each task. Two changes need the owner's approval, because they alter or extend its rules:
- **Retention:** raw events stay 14 days. Daily summaries are kept 400 days. User-written data is never pruned.
- **New hosts called by the backend:** `api.viewsforecasting.org`, `www.matteoiacoviello.com`, `www.treasury.gov`, `services9.arcgis.com`, `api.unhcr.org`. The browser still loads nothing external.

Also:
- Every number shows its source and its date or year. Missing data reads "No data", never 0.
- No single power or risk total. News, outside forecasts and user judgements are never combined.
- Likelihood words always appear with their number.
- UI work uses the `impeccable` skill, keeps the current look, and is checked at 320, 390, 820, 1180 and 1440 px.
- Run backend and frontend tests at the end of every task: `make test`, all passing. Commit after each task.

## Review Focus

1. Another website open in the browser tries to write to the local server: refused. (Task 1)
2. The app was off for days, so some days are partial: they never count as "normal" days. (Task 3)
3. An outside source is down or sends an HTML error page with status 200: last saved copy shown with its date, and other panels unaffected. (Task 1)
4. A country absent from a dataset (Taiwan in the World Bank, Kosovo in UN votes): "No data", no crash, no zero. (Tasks 5, 8)
5. The user edits a forecast after the outcome is known: the original stays, so the score stays honest. (Task 12)

## File Structure

```
backend/app/
  datasets.py     DatasetClient: fetch, parse, cache, fall back to the saved copy
  sources/        one parser per source: views.py gpr.py ofac.py portwatch.py profile.py
  daily.py        daily summary tables, unusual activity, pair history
  evidence.py     outlet counts
  notes.py        SQL for watchlist, signposts, forecasts, analyses
  routes/         world.py, notes.py (APIRouter each); main.py keeps the existing routes
  data/un_votes.csv   iso3,year,position (latest 10 years, built by make reference)
frontend/src/
  sections/Monitor.tsx World.tsx Notebook.tsx Learn.tsx
  charts/LineChart.tsx    SVG, tooltip, and a table view
  learn/lessons.ts
```

---

## Phase A: Trust what you see

### Task 1: Foundations

**Files:** Create `backend/app/datasets.py`, `backend/app/routes/{__init__,world,notes}.py`, `backend/tests/test_datasets.py`, `backend/tests/test_security.py`, `frontend/src/sections/Monitor.tsx`. Modify `backend/app/main.py`, `frontend/src/App.tsx`, `frontend/src/state.ts`.

**Interfaces:** Produces
- `Dataset(key: str, urls: tuple[str, ...], parse: Callable[[list[bytes]], Any], max_age: timedelta)` (frozen dataclass)
- `Loaded(value: Any, fetched_at: datetime, stale: bool)`
- `DatasetClient(http, db_path, now).get(ds: Dataset) -> Loaded | None`, stored through the existing `cache_get`/`cache_put`; available as `app.state.datasets`
- Every dataset route returns `{data, source, fetched_at, stale}`, or 503 when nothing was ever saved
- `useTracker()` gains `section: "monitor" | "world" | "notebook" | "learn" | "history"` and `setSection`

- [x] Failing tests, `test_datasets.py`: fresh copy makes no request; expired copy refetches; `test_html_error_page_keeps_saved_copy` (200 with `<html>`, parser raises `ValueError` -> `stale is True`, old value); nothing saved -> `None`; two simultaneous calls make one download.
- [x] Implement `DatasetClient.get`, one `asyncio.Lock` per key.
- [x] Failing tests, `test_security.py`: a POST with `Origin: https://evil.example` -> 403; with `Origin: http://127.0.0.1:8765` or `http://localhost:5173` -> passes; any request with `Host: evil.example` -> 400.
- [x] Implement: Starlette `TrustedHostMiddleware` with `127.0.0.1`, `localhost`, `testserver`; and middleware refusing non-GET requests with a foreign `Origin`.
- [x] Move today's screen into `Monitor.tsx` unchanged; add the section switcher (top bar on wide screens, bottom tabs on phones). Only sections that exist are shown. Existing frontend tests pass unmodified apart from imports.

### Task 2: Evidence check (feature 1)

**Files:** Create `backend/app/evidence.py`, `backend/tests/test_evidence.py`. Modify `db.py` (`_event` callers), `api.ts`, `EventText.tsx`.

**Interfaces:** Produces `outlets(conn, event_ids: list[int]) -> dict[int, int]`; `TrackerEvent` gains `outlets: number`.

Two events are the same story when `iso3`, `event_date`, the unordered actor country pair and the first two digits of `event_code` all match. Count distinct link domains, ignoring `www.`.

- [x] Failing tests: three domains -> 3; the same domain twice -> 1; `www.bbc.com` and `bbc.com` -> 1; swapped actors still match; no actor countries -> matches only on the other fields.
- [x] Implement `outlets` as one query for all ids.
- [x] UI: "1 outlet" (muted, with "Not confirmed by others yet"), "3 outlets". Never the word "verified".
- [x] Measure `/api/feed` and `/api/country/USA?window=7d` on the 700,000-row database: each under 300 ms.

### Task 3: Daily summaries and unusual activity (feature 2)

**Files:** Create `backend/app/daily.py`, `backend/tests/test_daily.py`. Modify `db.py` (schema), `ingest.py` (call before `prune`), `main.py`, `CLAUDE.md` (retention line), `Monitor.tsx`.

**Interfaces:** Produces
- Tables `daily_country(day, iso3, n, conflicts)`, `daily_pair(day, a, b, n, conflicts, cooperation, goldstein_sum)` with `a < b`, `daily_coverage(day, files)`
- `roll_up(conn, now) -> None`, `prune_daily(conn, now, days=400) -> int`
- `unusual(conn) -> {ready: bool, days: int, countries: [{iso3, iso2, name, conflicts, normal, times}]}` at `GET /api/unusual`

Rules: a day is the UTC day of `added_at`. A **full day** has at least 90 of 96 files. `normal` is the median of full days before the current 24 hours; at least 7 are needed. Flag when `conflicts >= 10` and `(conflicts - normal) / max(1.4826 * MAD, sqrt(normal), 1) >= 3`.

- [x] Failing tests: running `roll_up` twice changes nothing; a day partly removed by `prune` keeps its earlier full summary; a 60-file day is not used; 6 full days -> `ready is False`; steady 20 a day then 60 -> flagged with `times == 3.0`; steady 2 then 8 -> not flagged; `normal == 0` -> `times is None`.
- [x] Implement each function in the order listed.
- [x] UI: "Unusual today" strip above the country list. Not ready: "Learning what is normal: 4 of 7 days". None flagged: "Nothing unusual today".

### Task 4: Learn (feature 3)

**Files:** Create `frontend/src/learn/lessons.ts`, `lessons.test.ts`, `sections/Learn.tsx`.

**Interfaces:** Produces `Lesson = {id, level: "beginner" | "intermediate" | "advanced", title, minutes, body: string[], tryIt: {label, section}, sources: {label, url}[]}` and `<LearnLink id>` for other screens.

Lessons, in order. **Beginner:** what geopolitics is; states and sovereignty; why geography matters; how to read a news event; talk against action; what the tension score means. **Intermediate:** sea power and the Heartland; alliances and deterrence; measuring power; sanctions; energy and chokepoints; country risk. **Advanced:** competing hypotheses; indicators and warning; probability words; forecasting and Brier scores; weaponized interdependence; critical geopolitics.

- [x] Failing tests: 18 unique ids, 6 per level; each body is 120 to 350 words with at least one `https:` source; every `tryIt.section` exists.
- [x] Write the lessons in plain language. Check each claim against its linked source while writing, and state disagreement where the research found it (ACH, power totals). Before printing the seven ICD 203 number bands, confirm them against the directive.
- [x] UI: list by level, reading view, "Mark as read" kept in `localStorage`. Add `<LearnLink>` beside the tension score, outlet count and unusual strip.

---

## Phase B: Understand countries and relationships

### Task 5: Relationship tracker (feature 4)

**Files:** Create `backend/app/data/un_votes.csv`, `frontend/src/panels/Relationship.tsx`, `frontend/src/charts/LineChart.tsx`. Modify `scripts/build_reference.py`, `daily.py`, `routes/world.py`, `CountryPanel.tsx`.

**Interfaces:** Consumes `daily_pair`. Produces `pair_history(conn, a, b) -> [{day, conflicts, cooperation, goldstein, full}]`; `GET /api/pair/{a}/{b}` -> `{a, b, days, votes: {year, a, b, gap, rank, of} | null, events}`; `LineChart({series, label, unit})`.

`gap` is the absolute difference in UN position; `rank` places it among all of country `a`'s gaps, closest first. Source: Dataverse file 14098429, column `IdealPointFP`.

- [x] Failing tests: `/pair/USA/CHN` and `/pair/CHN/USA` give the same days; same country twice -> 422; Kosovo -> `votes is None`; missing days are gaps, not zeros; days with `full: false` are marked.
- [x] Implement; UI opens from any row in "Most hostile" or "Most cooperative", or by choosing two countries. Label: "Based on news coverage and UN votes".

### Task 6: Conflict forecast (feature 5)

**Files:** Create `backend/app/sources/views.py`, `tests/test_views.py`, `frontend/src/panels/Forecast.tsx`.

**Interfaces:** Produces `latest_run(body) -> str` (highest `fatalitiesNNN_YYYY_MM_tNN` by date, then model number) and `parse_views(body) -> {iso3: [{month: "YYYY-MM", deaths: float, chance: float}]}`; `GET /api/country/{iso3}/forecast`; `GET /api/forecasts` (all countries, highest chance next month first).

Source: `https://api.viewsforecasting.org/{run}/cm/sb?pagesize=7000`; fields `isoab`, `year`, `month`, `main_mean`, `main_dich`. `latest_run` needs the index first, so this dataset makes two requests. Refresh daily.

- [x] Failing tests: run choice across a year boundary; 36 months per country; a response with `page_count > 1` raises `ValueError` rather than silently losing countries.
- [x] UI: "Chance of 25+ battle deaths" for the next 3 months, a 36-month chart, "Forecast by VIEWS, not by this app", CC BY-SA credit. Show 0.0% as "under 0.1%" and 100% as "over 99.9%".

### Task 7: Sanctions exposure (feature 8)

**Files:** Create `backend/app/sources/ofac.py`, `tests/test_ofac.py`, `frontend/src/panels/Sanctions.tsx`.

**Interfaces:** Produces `parse_ofac([sdn_bytes, add_bytes]) -> {iso3: {names: int, programs: [[str, int]]}}`; `GET /api/country/{iso3}/sanctions`.

`sdn.csv`: column 0 id, column 3 programmes joined by `] [`. `add.csv`: column 0 id, column 4 country. No header rows; `-0-` means empty. Refresh daily.

- [x] Failing tests: one name with two addresses in a country counts once; `UKRAINE-EO13662] [RUSSIA-EO14024` gives two programmes; `-0-` is skipped; Russia, Iran, Burma, "Korea, North" and "Congo, Democratic Republic of the" map correctly; unmatched names are logged.
- [x] UI wording, exact, with the real count for {n}: "{n} names on the US sanctions list have an address here. This does not mean the country itself is sanctioned."

### Task 8: Country profile and compare (feature 7)

**Files:** Create `backend/app/sources/profile.py`, `tests/test_profile.py`, `frontend/src/panels/Compare.tsx`, `sections/World.tsx`.

**Interfaces:** Produces `GET /api/profile?iso3=USA,CHN` (1 to 4) -> `[{iso3, domains: [{key, label, metrics: [{label, value, unit, year, rank, of}]}]}]`; missing metrics have `value: null`.

| Domain | Metrics |
|---|---|
| Economy | `NY.GDP.MKTP.PP.KD`, `NY.GDP.PCAP.PP.KD` |
| Military | `MS.MIL.XPND.CD`, `MS.MIL.XPND.GD.ZS` |
| Dependence | `EG.IMP.CONS.ZS` (net energy imports), `NE.TRD.GNFS.ZS` (trade, % of GDP) |
| Stability | `GOV_WGI_PV.EST` (about -2.5 to 2.5) |
| Displacement | UNHCR refugees and internally displaced people, by origin |

- [x] Failing tests: Taiwan -> null World Bank metrics, no crash; UNHCR numbers sent as strings (`"0"`) parse; 5 countries -> 422; ranks ignore World Bank regional groups; the response contains no total.
- [x] UI: one table per domain, countries as columns, year under each value. Phones scroll sideways inside the table only.

---

## Phase C: See the world system

### Task 9: Global risk barometer (feature 9)

**Files:** Create `backend/app/sources/gpr.py`, `tests/test_gpr.py`. Modify `pyproject.toml`, `World.tsx`.

**Interfaces:** Produces `parse_gpr(xls) -> {world: [{month, risk, threats, acts}], countries: {iso3: [{month, value}]}}`; `GET /api/risk?iso3=`.

Columns `month` (Excel serial date), `GPR`, `GPRT`, `GPRA`, `GPRC_<ISO3>`. The workbook goes back to 1900, but these columns start in 1985.

- [x] Failing tests: serial 46327 -> `2026-11`; blank pre-1985 cells skipped; a country without a column -> no data.
- [x] UI: threats and acts as two lines over the last 5 years, with "All since 1985". One sentence compares the latest month with its 10-year average.

### Task 10: Chokepoint watch (feature 10)

**Files:** Create `backend/app/sources/portwatch.py`, `tests/test_portwatch.py`, `frontend/src/panels/Chokepoints.tsx`.

**Interfaces:** Produces `GET /api/chokepoints?window=` -> `[{id, name, ships_per_day, tankers_per_day, nearby_conflicts, events}]`.

Source: layer `PortWatch_chokepoints_database/FeatureServer/0`; `vessel_count_total` and `vessel_count_tanker` are per year, so divide by 365. Nearby means a `precise` event of quad class 3 or 4 within 300 km (haversine).

- [x] Failing tests: Suez 19,787 a year -> 54.2 a day; 299 km counts and 301 km does not; distance is right across the 180° line; an ArcGIS `{"error": ...}` body with status 200 raises `ValueError`.
- [x] UI: ordered by nearby conflict news. Label traffic "Typical traffic, not live". Credit "UN Global Platform; IMF PortWatch".

---

## Phase D: Do your own analysis

### Task 11: Watchlist and signposts (feature 6)

**Files:** Create `backend/app/notes.py`, `tests/test_notes.py`, `frontend/src/panels/Watchlist.tsx`. Modify `routes/notes.py`, `ingest.py`.

**Interfaces:** Consumes `unusual`, `country_scores`. Produces tables `watch(iso3, added_at)` and `signposts(id, iso3, metric, threshold, created_at, met_at, seen_at)`; `metric` is `score`, `conflicts` or `unusual`; `check_signposts(conn, now) -> list[int]`, run after each ingest; `GET/PUT/DELETE /api/watch/{iso3}`; `GET/POST/DELETE /api/signposts`.

- [x] Failing tests: a rule fires once, not on every poll; it re-arms only after the value drops below the threshold; no score -> does not fire; `prune` never touches these tables.
- [x] UI: star on each country, watched countries first in Monitor, "2 signposts met" in the top bar. No system notifications.

### Task 12: Forecast journal (feature 11)

**Files:** Create `frontend/src/panels/Forecasts.tsx`, `sections/Notebook.tsx`. Modify `notes.py`, `routes/notes.py`.

**Interfaces:** Produces `forecasts(id, question, iso3, due, created_at, outcome, resolved_at)`; `forecast_updates(id, forecast_id, chance, reason, made_at)`; `brier(updates, outcome, created_at, resolved_at) -> float`; `calibration(conn) -> [{band, count, average_chance, happened}]`; routes `GET/POST /api/forecasts-journal`, `POST .../{id}/updates`, `POST .../{id}/resolve`.

`brier` is the time-weighted mean of `(chance - outcome)²`, each estimate counting for the time it stood. Range 0 to 1; 0.25 is the score for always saying 50%.

- [x] Failing tests: one 80% forecast that happened -> 0.04; 50% for half the time then 90%, happened -> 0.13; updating or resolving a resolved forecast -> 409; chance outside 1 to 99 -> 422; calibration hidden under 10 resolved forecasts.
- [x] UI: question, due date, chance slider with its word and number, reason. Prompt first: "How often has something like this happened before?"

### Task 13: Analysis notebook (feature 12)

**Files:** Create `frontend/src/panels/Hypotheses.tsx`, `ach.ts`, `ach.test.ts`. Modify `notes.py`, `routes/notes.py`.

**Interfaces:** Produces `analyses(id, title, body JSON, updated_at)`; `Analysis = {hypotheses: string[], evidence: {text, url, credibility: 1|2|3, marks: ("CC"|"C"|"N"|"I"|"II")[]}[], assumptions: {text, confidence: "solid"|"caveated"|"unsupported"}[]}`; `inconsistency(a) -> number[]`; `diagnostic(e) -> boolean`; CRUD at `/api/analyses`.

`inconsistency` sums I = 1 and II = 2, each times credibility; support adds nothing. `diagnostic` is false when all marks are equal.

- [x] Failing tests: score arithmetic; removing a hypothesis removes its marks; a `javascript:` link renders as plain text; two tabs saving the same analysis -> the older save gets 409.
- [x] UI: hypotheses as **rows** and evidence as columns (the layout a 2024 study tied to less confirmation bias), cards on phones, "Add to analysis" on any event. Result wording: "Least contradicted by your evidence", never "most likely".

### Task 15: History maps (feature 13, added 2026-12-29; built right after Task 1)

Twenty world maps from 3000 BC to 2019, showing who ruled what.

**Files:** Create `backend/scripts/atlas_data.py` (years, texts, label fixes, lineages), `backend/scripts/build_history.py`, `backend/tests/test_history.py`, `frontend/public/history/*.json`, `frontend/src/history/atlas.ts`, `frontend/src/history/WorldMap.tsx`, `frontend/src/sections/History.tsx`, `frontend/src/history.css`. Modify `Makefile` (`make atlas`).

**Years:** 3000, 2000, 1000, 500, 323, 200 BC; 100, 400, 600, 800, 1000, 1279, 1492, 1600, 1715, 1815 AD from `aourednik/historical-basemaps` (GPL-3.0, pinned commit). 1914, 1938, 1960, 2019 from CShapes 2.0 (ETH Zurich), which records the owner of each colony. Skipped because their labels do not match their date: 1500 BC, 700 AD.

**Interfaces:** Produces `index.json` = `{maps: [{id, year, label, title, text, note, source, powers: [{name, line, color, area}]}]}` and `<id>.json` = `{viewBox, shapes: [{name, power: number | null, ruler: string | null, d}]}`. `line` is one lineage across maps ("China": Han, Tang, Ming, Qing). `area` is in million km2.

- [x] Failing tests: Equal Earth projection of known points; a ring thinner than the grid is dropped; shared borders stay shared after rounding; Antarctica dropped; label fixes applied; every one of the 20 maps has 5 to 8 powers, each with a shape, and no two sharing a color; a lineage keeps its color; Kenya is British in 1914 and nobody's colony in 2019.
- [x] UI: map, slider with previous, next and play, list of leading powers, click a territory to see who held it, follow one power through all 20 maps with its area. Phones scroll the map sideways natively. Ancient maps say borders are approximate. No map tiles, nothing loaded from outside.

### Task 14: Finish

- [x] Update `README.md`, `CLAUDE.md` (hosts, commands) and the credits list.
- [x] Offline run: every section opens from saved data with its date shown.
- [x] Real run against all live sources: record load times and any source that failed.
- [x] All sections at the five widths: no overflow, keyboard usable, no external requests from the browser.
