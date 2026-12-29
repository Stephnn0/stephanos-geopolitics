# Geo Tracker

A page, running on your own computer, that lists the world's countries by how much recent news about them is about conflict, and shows what that coverage says when you click a country.

There are no accounts, API keys or cloud services. The server listens on `127.0.0.1` only.

## Install and run

You need [uv](https://docs.astral.sh/uv/), Node.js 22 or newer, and `make`.

```sh
make setup
make run
```

`make run` builds the page if it has changed, starts the server and opens <http://127.0.0.1:8765>. Stop it with Ctrl-C.

The first launch downloads two days of history (192 files), and the list fills in as they arrive. After that the app checks for new data every 5 minutes while it runs. When it has been off, it fills in what it missed, up to the last 48 hours. Events are kept for 14 days in `data/geo.db`; delete that file to start over.

Without internet, the page still opens and shows the last data it stored.

## Using it

- **The main list** groups countries by continent. Continents and countries with the most conflict events come first, and the number beside each is that count.
- **Time window** (24 hours, 3 days, 7 days), below the top bar, drives the list and the country panel.
- **Latest events** shows the newest reports, with the flags of the countries involved. Click a flag to open that country.
- **Categories**, in the dropdown under Latest events, filter the event lists. They never change a count or a score.
- **Click a country**, or type its name in the search box, for its score, headlines, top events, relations and key facts. Press Esc to close it.
- **On a narrow screen**, tabs at the bottom switch between Countries and Latest events, and a country opens over the page. The server only accepts connections from this computer, so another device such as a phone cannot open it.

- **History maps** shows 20 world maps from 3000 BC to 2019. Move the slider or press play, click a territory to see who held it, and click a leading power to follow its size through time.

The change shown in the country panel compares a window with the one before it, so it needs twice the window in unbroken history: 2 days for the 24-hour view, 6 for 3 days, 14 for 7 days. A gap of more than 3 hours starts that count again.

## How the score works

The score, from 0 to 100, is the share of a country's recent geopolitical coverage that is about conflict.

```
weight of an event = its number of mentions, at most 100
score = 100 × (material conflict + 0.35 × verbal conflict) / (all events + 50)
```

Each term is a sum of weights. Using a share keeps the score from simply measuring media attention. The order of the list does not have that protection: it is a plain count, so heavily covered countries such as the United States rank high. The cap stops one viral story from dominating, and the added 50 damps thinly covered countries. A country with fewer than 10 events in the window is gray, which means "not enough data", never "calm". The constants are in `backend/app/scoring.py`.

Only some events count: root events that involve two countries or a political or armed actor, in a known country, dated within a week of being reported.

## Limits

**This is a media signal, not a risk rating.** Do not use it to decide whether a place is safe.

- GDELT is coded by software from news text. It misreads some stories and counts repeats.
- English-language and heavily covered regions are over-represented.
- Headlines come from a free service with a strict rate limit, so they are sometimes unavailable. The source links on events still work.
- World Bank figures are yearly and lag by a year or two. The year is always shown.

- History maps are simplified. Ancient borders are estimates, and some labels from the source are corrected in `backend/scripts/atlas_data.py`. The last map is from 2019.

## Development

```sh
make test   # backend and frontend tests; no network needed
make dev    # API with reload on 127.0.0.1:8765
make web    # page with hot reload, beside `make dev`
make atlas  # rebuild the history maps; needs network
```

The design and build plan are in `PLAN.md`.

## Credits

- Events and headlines: [The GDELT Project](https://www.gdeltproject.org/)
- Key facts: [World Bank Open Data](https://data.worldbank.org/), CC BY 4.0
- Country codes and continents: [GeoNames](https://www.geonames.org/), CC BY 4.0
- History maps before 1900: [historical-basemaps](https://github.com/aourednik/historical-basemaps), GPL-3.0
- History maps from 1914: [CShapes 2.0](https://icr.ethz.ch/data/cshapes/) (Schvitz et al.), CC BY-NC-SA 4.0 on its website, GPL in the R package used here
- Typeface: [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License

Check the two map licences before publishing or selling this app: one forbids commercial use.

The list of countries and territories comes from GeoNames. It is not a statement on disputed territory.
