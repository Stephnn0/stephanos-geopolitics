# CLAUDE.md — geo-tracker

PLAN.md is the source of truth. Work one task at a time.

## How to work

- Work **method by method**: do the setup and add one empty method, then fill in one method at a time. Never write several methods in one go.
- For each method: stub, failing test, implementation, passing test.
- Stop at the end of each task, show what works, and wait for my OK.
- Tests never touch the network. Use fixtures and `httpx.MockTransport`.

## Global constraints

- Server binds to `127.0.0.1:8765` only.
- All times are stored and sent as UTC ISO 8601 (`2026-12-25T12:15:00Z`). The browser converts to local time.
- Countries are identified by ISO 3166 alpha-3 everywhere after parsing. Kosovo is `XKX`.
- Raw events are kept 14 days; daily summaries (counts only) 400 days. Headlines and bylines follow the raw events; GDELT article files are filled in for the last 12 hours only. First-run backfill is 2 days (192 files).
- The `past_*` tables are the archive since 2020, one day a week, at most 100 events per country per year. Never prune them. Only `make past` fills them (about 15 GB); the app itself only adds new weeks to an archive that exists.
- Names of people in the news are kept per country: the 20 most named per day, 400 days.
- At most 4 parallel GDELT file downloads. DOC API calls are serialized, at least 6 seconds apart.
- External links render only for `http:` and `https:` URLs, with `rel="noopener noreferrer"`.
- The backend contacts only the hosts listed in README.md. Nothing the person writes leaves the computer.
- `watch`, `signposts`, `forecasts`, `forecast_updates` and `analyses` are the person's own notes: never prune, drop or rebuild them.
- The page loads no external fonts, images or scripts.

## Commands

- `make setup` — install backend deps (uv) and frontend deps (npm)
- `make run` — build the UI if needed, serve everything on 127.0.0.1:8765 and open the browser
- `make test` — run backend and frontend tests
- `make dev` — run the API with reload on 127.0.0.1:8765
- `make web` — run the UI with hot reload, proxying `/api` to `make dev`
- `make past` — fill the archive since 2020 in `data/geo.db` (needs network, about 15 GB; can be stopped and resumed)
- `make reference` — regenerate `backend/app/data/countries.csv` and `frontend/public/countries.geojson` (needs network)
- `make factbook` — rebuild the stored country facts in `backend/app/data/factbook.json` (needs network)
- `make resources` — rebuild the stored places of power plants, data centers, minerals, oil and gas in `backend/app/data/resources.json` (needs network)
- `make places` — rebuild cities and peaks in `backend/app/data/places.json` and `frontend/public/terrain.json` (needs network)
- `make companies` — rebuild the technology companies in `backend/app/data/companies.json` (needs network)
- `make timeline` — rebuild the historical events in `backend/app/data/timeline.json` (needs network)
- `make atlas` — rebuild the 20 history maps in `frontend/public/history` (needs network)
