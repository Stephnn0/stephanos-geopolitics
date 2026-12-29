# Geo Tracker

A world map, running on your own computer, that shows how much of each country's recent news coverage is about conflict, and what that coverage says when you click a country.

There are no accounts, API keys or cloud services. The server listens on `127.0.0.1` only.

## Install and run

You need [uv](https://docs.astral.sh/uv/), Node.js 22 or newer, and `make`.

```sh
make setup
make run
```

`make run` builds the page if it has changed, starts the server and opens <http://127.0.0.1:8765>. Stop it with Ctrl-C.

The first launch downloads two days of history (192 files), and the map fills in as they arrive. After that the app checks for new data every 5 minutes while it runs. When it has been off, it fills in what it missed, up to the last 48 hours. Events are kept for 14 days in `data/geo.db`; delete that file to start over.

Without internet, the map still opens and shows the last data it stored.

## Using it

- **Time window** (24 hours, 3 days, 7 days) drives the scores, dots and country panel.
- **Categories** filter the dots and event lists. They never change a score.
- **Click a country**, or type its name in the search box, for its score, headlines, top events, relations and key facts. Click the ocean or press Esc to close it.
- **Click a numbered circle** to zoom in on a group of events, or a symbol to read the event.

A change compares a window with the one before it, so it needs twice the window in unbroken history: 2 days for the 24-hour view, 6 for 3 days, 14 for 7 days. A gap of more than 3 hours starts that count again.

## How the score works

The score, from 0 to 100, is the share of a country's recent geopolitical coverage that is about conflict.

```
weight of an event = its number of mentions, at most 100
score = 100 × (material conflict + 0.35 × verbal conflict) / (all events + 50)
```

Each term is a sum of weights. Using a share keeps the map from simply ranking countries by media attention. The cap stops one viral story from dominating, and the added 50 damps thinly covered countries. A country with fewer than 10 events in the window is gray, which means "not enough data", never "calm". The constants are in `backend/app/scoring.py`.

Only some events count: root events that involve two countries or a political or armed actor, in a known country, dated within a week of being reported.

## Limits

**This is a media signal, not a risk rating.** Do not use it to decide whether a place is safe.

- GDELT is coded by software from news text. It misreads some stories and counts repeats.
- English-language and heavily covered regions are over-represented.
- Events placed only at country level count toward the score but are not drawn, because they would all sit on one point.
- Headlines come from a free service with a strict rate limit, so they are sometimes unavailable. The source links on events still work.
- World Bank figures are yearly and lag by a year or two. The year is always shown.

## Development

```sh
make test   # backend and frontend tests; no network needed
make dev    # API with reload on 127.0.0.1:8765
make web    # page with hot reload, beside `make dev`
```

The design and build plan are in `PLAN.md`.

## Credits

- Events and headlines: [The GDELT Project](https://www.gdeltproject.org/)
- Key facts: [World Bank Open Data](https://data.worldbank.org/), CC BY 4.0
- Country shapes: [Natural Earth](https://www.naturalearthdata.com/), public domain
- Country codes: [GeoNames](https://www.geonames.org/), CC BY 4.0
- Map drawing: [MapLibre GL JS](https://maplibre.org/)
- Typeface: [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License

Borders come from Natural Earth, which draws de facto control. They are not a statement on disputed territory.
