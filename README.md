# Geo Tracker

![The start screen: a globe with countries in different colors, today's top news on the left, and buttons for the news lists on the right](docs/images/globe.png)

A tool, running on your own computer, for following and studying geopolitics. It is built from eight blocks: geography, political power, economics, security, resources, technology, history and relationships. It has a page for every country, live news, rankings, conflict forecasts and 20 history maps.

There are no accounts, API keys or cloud services. The server listens on `127.0.0.1` only.

## Install and run

You need [uv](https://docs.astral.sh/uv/), Node.js 22 or newer, and `make`.

```sh
make setup
make run
```

`make run` builds the page if it has changed, starts the server and opens <http://127.0.0.1:8765>. Stop it with Ctrl-C.

The first launch downloads two days of history (192 files), and the list fills in as they arrive. After that the app checks for new data every 5 minutes while it runs. When it has been off, it fills in what it missed, up to the last 48 hours. Events, headlines and who wrote them are kept for 14 days, and daily counts per country, website and reporter for 400 days, in `data/geo.db`.

**Past years are a separate step.** `make past` fetches one day a week since January 2020 from GDELT's daily files. It downloads about 15 GB and keeps about 170 MB of it. It takes about 10 to 40 minutes, can be stopped and started again, and can run while the app is open. After that, the app adds each new week by itself.

Reporter names come from a second set of GDELT files, about 5 MB every 15 minutes. That is up to 200 MB at first launch and 400 MB for a full day of running. After a pause, these are filled in for the last 12 hours only.

**Your signposts are in that file too**, and so is anything you kept in the Notebook of earlier versions. They exist nowhere else. Copy `data/geo.db` to back them up while the app is stopped. Deleting it deletes them.

Without internet, the page still opens and shows the last data it stored, with its date.

## Using it

- The app has one phone-style layout on every screen, centered on the globe. The **menu**, top left, leads to Compare, Two countries, Sources and the history maps. The first three open over the globe.
- **Globe** is the start screen. Drag to turn it, scroll or pinch to zoom, or type a name to fly there. Pointing at a country shows its flag, capital and leaders; a click opens its page over the globe (on a touch screen, a second tap). A few areas without a page are gray. Borders are Natural Earth's, which show who controls an area, not who has a right to it.
- **Rankings**, beside the search, color the globe by where each country stands on one of 20 figures, such as size of economy or political stability, and list them all with their values. Each of the seven colors holds about a seventh of the countries. Chosen filters narrow the list. Closing it gives the globe its own colors back.
- **Filters**, next to it, color the globe by a trait instead: the political system (12 kinds) or federal against unitary. Choose a kind and only its countries keep their color, with a list to find them. Kinds of one filter add up, and different filters narrow each other: Presidential republic with Federal leaves the United States, Mexico, Brazil and four more. The kinds come from the CIA World Factbook of January 2026, with some corrected by hand in `backend/scripts/government.py`.
- **The news now**, on the left of the globe, shows when the app last checked for news, how many events there were, and the top 3 news of the last 24 hours: the most mentioned stories, each about something else. The round arrow checks for news at once; GDELT publishes every 15 minutes, so there is not always something new. On a phone, tap **News today** to open it.
- **News around the world**, in the lower left corner, shows one story at a time: a country, its main headline of the last 24 hours and a short description. After 9 seconds it gives way to the next country, starting with those with the most stories, and the globe turns along unless you moved it in the last 20 seconds. Pause it or skip ahead with its buttons; it also waits while you point at it. With a filter on, it visits only the matching countries. GDELT decides which country a story belongs to, and is sometimes wrong.
- **The buttons beside the globe** each open one window over it: good news, bad news and most news (the top 20 countries), all countries, the latest events, and **Explained**, which says what every number and colour means. Esc or a click beside it closes it.
- **An event** is something one side did or said to another, found in a news story by GDELT's computer. One story can hold several events, and several stories can report the same one.
- **The short description** under an event is what the story's own website says about it, not a summary by this app. It is fetched when the event is first shown and kept as long as the event. Some websites refuse or have none; then the headline is shown, or nothing.
- **Blue is good news, red is bad news.** Diplomacy is good; accusations, threats, protests, sanctions, military moves and violence are bad. A computer decides by the kind of event, not by who is right.
- **A country opens over the page, in five categories**: Now, People & power, Land & resources, Economy & technology, and Security & world. Each has two or three parts. From a list of news it opens on Latest news. A neighbour or related country opens on the part you are on.
- **People have photos**, from Wikimedia Commons. They are matched by name, so now and then one can show someone else with the same name; people without a match show their initials.
- **Geography has a map** with the largest cities, peaks, rivers, lakes, mountains and deserts, each with a switch. Click a country around it to open that one.
- **Economics, Security and Technology draw figures since 2000.** Choose a tile to see it large. Economics also shows what the economy is made of, year by year, and who the country trades with.
- **Technology lists the best known companies** with their logo, field, staff and revenue where known. They are ordered by how many languages of Wikipedia describe them, and by size.
- **History is a timeline** with a row for each kind of event. Drag it, zoom in, or step from event to event with the arrows.
- **Political power is drawn**: who holds power, who is only ceremonial, and who elects, appoints or can stop whom. Every seat in parliament is a dot colored by party, and every judge a figure. Point at a part to see what it is connected to. The offices, seats and courts are from the CIA World Factbook of January 2026, with some corrected by hand; the names are live.
- **Resources has a map** of where a country's power plants, data centers, mineral deposits, and oil and gas fields are. Each count above it also turns that kind on or off. Point at a mark for its name and size, or choose one of the largest plants from the list. The lists are stored with the app and are not complete; see [Limits](#limits).
- **The news since 2020** is under Since 2020 and People: tension by month, then one year at a time, with up to 100 main events, the people named in the most weeks, and, on the Sources screen, the websites behind the events. Counts come from one day a week, so they are about a seventh of all news.
- **People in the news**, under People, lists who the last 7 days of stories name. A computer finds the names. It can confuse two people, take a place for a person, or list someone who is only mentioned. People are ranked by how many separate weeks or days they appear, because that removes most mistakes. GDELT's archive never names Emmanuel Macron, Xi Jinping, Kim Jong Un, Mohammed bin Salman or Rishi Sunak, so they are missing from past years. News from now on includes them.
- **All countries** groups countries by continent. The most bad news comes first. Each row shows how many events were bad and good, and the tension.
- **The period** (24 hours, 3 days, 7 days) is chosen above each list, and also counts for a country's Overview and Latest news.
- **Latest events** shows the newest reports, with the flags of the countries involved. Click a flag to open that country.
- **Categories**, in the dropdown under Latest events, filter the event lists. They never change a count or a score.
- **Click a country in any list** to open it. Press Esc to close it.
- The server only accepts connections from this computer, so another device such as a phone cannot open it.
- **Signposts**, in a country's Security part, tell you when it crosses a line you set, once, at the top of the app. They look at the last 24 hours.
- **Compare** puts up to four countries side by side, and **Two countries** shows how any two get along.
- **Sources** shows the news websites and reporters that appear most, with names, addresses and logos, and every dataset the app uses. Choose a country there to see which websites report on it. Open a website or reporter to see their latest stories.
- **History maps** shows 20 world maps from 3000 BC to 2019. Move the slider or press play, click a territory to see who held it, and click a leading power to follow its size through time.

The change shown in a country's Overview compares a window with the one before it, so it needs twice the window in unbroken history: 2 days for the 24-hour view, 6 for 3 days, 14 for 7 days. A gap of more than 3 hours starts that count again.

## How tension works

Tension, from 0 to 100, is how much of a country's recent news is bad. More tension means a bigger share of bad news, not more events.

| Tension | Level |
|---|---|
| 0 to 9 | Low |
| 10 to 19 | Moderate |
| 20 to 34 | High |
| 35 to 100 | Very high |

The levels follow how countries were spread in December 2026: half were under 12, a quarter over 20, and about one in twenty over 35. They are in `frontend/src/colors.ts`.

"Material conflict" below means bad actions, such as attacks, protests and sanctions. "Verbal conflict" means bad words, such as threats and accusations.

```
weight of an event = its number of mentions, at most 100
score = 100 × (material conflict + 0.35 × verbal conflict) / (all events + 50)
```

Each term is a sum of weights. Using a share keeps the score from simply measuring media attention. The order of the list does not have that protection: it is a plain count, so heavily covered countries such as the United States rank high. The cap stops one viral story from dominating, and the added 50 damps thinly covered countries. A country with fewer than 10 events in the window is gray, which means "not enough data", never "calm". The constants are in `backend/app/scoring.py`.

Only some events count: root events that involve two countries or a political or armed actor, in a known country, dated within a week of being reported.

## Predictions

Not built yet. The plan is in [docs/predictions.md](docs/predictions.md).

## Limits

**This is a media signal, not a risk rating.** Do not use it to decide whether a place is safe.

- GDELT is coded by software from news text. It misreads some stories and counts repeats.
- English-language and heavily covered regions are over-represented.
- Headlines come from a free service with a strict rate limit, so they are sometimes unavailable. The source links on events still work.
- World Bank figures are yearly and lag by a year or two. The year is always shown.
- Conflict forecasts and all comparison figures come from others and are shown as published.
- "2 outlets" means two websites carry the story, not that two reporters confirmed it.
- An analysis shows what your own marks add up to. It is not proof.
- The stored country facts are from the CIA World Factbook as of 22 January 2026. It closed soon after, so they will slowly go out of date.
- The resource map joins five lists of different ages. Power plants are from a 2021 release, with much data from 2017 to 2019, so newer solar and wind farms are missing. Nuclear plants in operation are from early 2024. Mineral deposits are from 2005 and include some that are mined out or were never mined. Data centers are what volunteers have mapped, and one site can count several times. Oil and gas fields are close to complete only for the United States. Do not compare countries by these counts.
- Technology companies and historical events come from Wikidata and are as complete as volunteers made them. Small countries have few. A company counts where it is registered, some fields are corrected by hand, and revenue is changed to US dollars at the average rate of its year. How large an event is drawn says how many languages of Wikipedia describe it, which favours Europe and North America.
- City sizes on the map are older estimates that include suburbs. Rivers and lakes are the large ones only.
- The list of top politicians joins two public sources and can miss a recent change. Some countries, mostly small ones, show fewer than five people. A date is shown beside each.
- Only about 3 in 10 stories name a person, because many websites do not publish it in a readable way. The reporter list favours those that do. Two people with the same name count as one, and now and then an organisation slips in.
- History maps are simplified. Ancient borders are estimates, and some labels from the source are corrected in `backend/scripts/atlas_data.py`. The last map is from 2019.

## What it contacts

The server, never the page, downloads public data from these hosts. Nothing you write is sent anywhere, but the country you open is part of some requests.

| Host | For | Checked |
|---|---|---|
| `data.gdeltproject.org`, `api.gdeltproject.org` | events, headlines, reporters | every 5 minutes; when you open a country |
| the news websites themselves, on the public internet only | the short description of a story; the website sees your internet address, as if you had opened the story | for the story in the lower left corner of the globe and the one after it, for the top 3 and the 30 latest events after each check; for other events when they are first shown |
| `api.worldbank.org` | key facts, yearly charts, comparison, rankings | when needed |
| `query.wikidata.org`, `www.cia.gov` | current leaders; names of news websites | when you open a country page; Wikidata also every 5 minutes for new websites |
| `en.wikipedia.org`, `commons.wikimedia.org`, `thumb.wikimedia.org`, `upload.wikimedia.org` | photos of leaders and people in the news, with their licences; they learn which names the app shows | when People or Political power is opened, once per name for 60 days |
| `icons.duckduckgo.com` | logos of news websites and technology companies; it learns which ones the app lists | when a logo is first shown |
| `api.unhcr.org` | displaced people | when needed |
| `api.viewsforecasting.org` | conflict forecasts | when needed |
| `www.treasury.gov`, which forwards to `sanctionslistservice.ofac.treas.gov` | US sanctions list | when needed |

## Development

```sh
make test   # backend and frontend tests; no network needed
make dev    # API with reload on 127.0.0.1:8765
make web    # page with hot reload, beside `make dev`
make atlas  # rebuild the history maps; needs network
make factbook  # rebuild the stored country facts; needs network
make resources  # rebuild the stored resource map; needs network
make places companies timeline  # rebuild the stored cities and terrain, technology companies, and history; needs network
```

The design and build plan are in `PLAN.md`.

## Credits

- Events and headlines: [The GDELT Project](https://www.gdeltproject.org/)
- Key facts: [World Bank Open Data](https://data.worldbank.org/), CC BY 4.0
- Country facts: CIA World Factbook, public domain, from the [factbook.json](https://github.com/factbook/factbook.json) copy, CC0
- Power plants: [Global Power Plant Database](https://datasets.wri.org/dataset/globalpowerplantdatabase), World Resources Institute, CC BY 4.0
- Nuclear plants: [GeoNuclearData](https://github.com/cristianst85/GeoNuclearData), ODbL
- Data centers: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL
- Mineral deposits: [Major mineral deposits of the world](https://mrdata.usgs.gov/major-deposits/), US Geological Survey, public domain
- Oil and gas fields: Wikidata, CC0
- Cities, rivers, lakes, mountains and deserts: [Natural Earth](https://www.naturalearthdata.com/), public domain
- Technology companies and historical events: Wikidata, CC0
- Photos of people: [Wikimedia Commons](https://commons.wikimedia.org/), each with its maker and licence under "Photo credits"
- Current leaders: [Wikidata](https://www.wikidata.org/), CC0, and [CIA World Leaders](https://www.cia.gov/resources/world-leaders/)
- Website names: Wikidata; logos through DuckDuckGo, and they belong to their owners
- Displaced people: [UNHCR Refugee Data Finder](https://www.unhcr.org/refugee-statistics/)
- Conflict forecasts: [VIEWS](https://viewsforecasting.org/), CC BY-SA 4.0
- Sanctions list: US Treasury, Office of Foreign Assets Control
- UN voting positions: Bailey, Strezhnev and Voeten, [Harvard Dataverse](https://dataverse.harvard.edu/dataset.xhtml?persistentId=doi:10.7910/DVN/LEJUQZ), CC0
- Country codes and continents: [GeoNames](https://www.geonames.org/), CC BY 4.0
- History maps before 1900: [historical-basemaps](https://github.com/aourednik/historical-basemaps), GPL-3.0
- History maps from 1914: [CShapes 2.0](https://icr.ethz.ch/data/cshapes/) (Schvitz et al.), CC BY-NC-SA 4.0 on its website, GPL in the R package used here
- Flags: [flag-icons](https://github.com/lipis/flag-icons), MIT
- Typeface: [Nunito](https://github.com/googlefonts/nunito), SIL Open Font License

Check the two map licences before publishing or selling this app: one forbids commercial use.

The list of countries and territories comes from GeoNames. It is not a statement on disputed territory.
