# Predictions: architecture plan

Status: **plan only, nothing here is built.** Written 2026-12-30.

## The idea

The app stores events, good and bad, per country and per pair of countries. From them it works out tension and its levels. The next step is to ask: when a country looked like this in the past, how often did a given outcome follow?

```
news  ->  events  ->  daily signals  ->  chance of an outcome  ->  what really happened  ->  score
                      (tension, mix,     ("12% in 30 days,         (from an independent
                       pairs, change)     usually 3%")              source)
```

The last two steps matter most. Without them the app only makes claims. With them it learns how often it is right, and shows it.

**Tension is a signal, not a cause.** Bad news goes with trouble, but it can also follow it, or only reflect more reporting. The app will say "countries like this had this outcome 12% of the time", never "tension will cause a war".

## What it would predict

Each outcome needs a yes-or-no definition, a time limit, and a source other than the news we predict from.

| Outcome | Question | Horizon | Who decides if it happened | Difficulty |
|---|---|---|---|---|
| Tension rises | Will a country move up at least one level and stay there 3 days? | 7 days | Our own daily data | Easiest. Build first |
| Relations worsen | Will the bad share between two countries rise well above their normal? | 30 days | Our own daily data | Easy |
| Relations improve | Will two countries have far more good news than their normal? | 30 days | Our own daily data | Easy |
| Sanctions | Will the US add a sanctions programme, or many new names, for a country? | 90 days | US Treasury (OFAC) list, already used | Medium. Changes must be stored first |
| War | Will fighting cause 25 or more battle deaths in a month? | 1 to 3 months | UCDP, which needs an access token | Hard. Rare, and VIEWS already does it well |
| Growth | Will the economy grow faster than its own 5-year average? | 1 year | World Bank, already used | Hard. Yearly data, and news may add nothing |

- The first three are checked against the same news feed. They show what the coverage will do, not what the world will do. The page must say so.
- For war, show the VIEWS forecast the app already has, and only add our own number if it beats theirs.
- VIEWS is a forecast, so it can never be used to decide what happened.

## What is missing today

1. ~~History is short.~~ **Done:** one day a week since 2020 is stored for every country, with the six kinds and the tension inputs (`past_totals`). Checked against live data for the same day (28 December 2026, 121 countries), tension agreed closely: median 13.0 against 13.1, correlation 0.91.
2. **The archive is weekly.** It suits questions of 30 days or more. "Tension rises in 7 days" has only one point a week to learn from.
3. **Pairs have no past.** The archive counts events per country, not between two countries.
4. **Live daily summaries are thin.** They keep only the number of events and of bad events.
5. **Outside data is overwritten.** The sanctions list keeps only its newest copy, so changes are lost.

**Tension alone would have missed the largest war in the archive.** Ukraine's tension was 19.1 in 2021 and 18.6 in 2022, the year of the full invasion. Its bad news rose from 3,406 events to 28,578, but its good news rose as much, because talks, visits and aid are also news. So the amount of bad news against a country's own normal must be a main signal, beside tension. Whether tension itself should be changed is a separate decision.

**Do not train on `past_events`.** It holds only the most mentioned events, so it is for reading. The counts in `past_totals` include every event.

## Parts

Each part is one file with one job. New backend code goes in `backend/app/predict/`.

| Part | Job |
|---|---|
| `signals.py` | Turns daily summaries into numbers for one country or pair on one day. Uses only what was known on that day |
| `outcomes.py` | The outcome definitions, and whether each one happened |
| `app/past.py` | Built. Reads old GDELT files and keeps weekly counts |
| `models.py` | The simple rules to beat, and the model |
| `backtest.py` | Replays the past: train on earlier data, predict the next period, compare |
| `publish.py` | Once a day, saves today's chances. A saved chance is never changed |
| `routes/predictions.py` | Gives them to the page |

### Signals, version 1

For a country: tension now, its change over 7 and 30 days, days at its present level, share of each of the six kinds, number of events against its own normal, and the share of bad words against bad actions. For a pair: the same from their shared events, plus their average GDELT Goldstein score.

Slow facts such as government type or income can come later, one at a time, if they improve the score.

### New tables

```sql
daily_mix        (day, iso3, category, n)                 -- the six kinds
daily_tension    (day, iso3, m3, m4, total, score)        -- score inputs, so a changed formula can be recomputed
sanction_changes (day, iso3, program, added, removed)
outcomes         (outcome, subject, start_day, end_day, happened, source, decided_at)
models           (id, outcome, version, trained_to, settings, backtest)
predictions      (model_id, subject, made_on, end_day, chance, usual, reasons, happened)
```

`subject` is a country (`FRA`) or a pair (`FRA-RUS`). `usual` is the simple rule's chance, saved beside ours. The new daily tables would need longer than the present 400 days. Raw events still go after 14.

A daily run is small: about 250 countries and a few thousand pairs. It fits in SQLite, on this computer, with no AI service.

## How the chance is made

1. **Simple rules first.** "It happens as often as it usually does", and "tomorrow looks like today". These are hard to beat and are the bar for everything else.
2. **Then one simple model per outcome:** logistic regression. It works with few examples, and it can show its reasons ("tension up 9 in a week").
3. **Anything more complex** only if it clearly wins in the replay.

A person's own forecasts in the Notebook stay separate. Later the page can show whose were better.

## How we know it works

- **Replay in time order.** Never train on anything later than the day being predicted, and leave a gap as long as the horizon.
- **Brier score** against the simple rule. It is the score the Notebook already uses.
- **Calibration:** of all the times it said 20%, did it happen about 20% of the time?
- **False alarms** counted and shown, since most rare warnings are wrong.
- **The rule for release:** an outcome appears in the app only if it beats the simple rule on at least two separate past years. Otherwise the page says "we cannot predict this yet".
- After release, if it falls behind the simple rule for 90 days, it is hidden automatically.

## Known traps

- **More news is not more trouble.** News volume grows over the years and differs by country, so signals are compared with the country's own normal.
- **Old and new files differ.** GDELT changed its method in 2015. Start the history there, at the earliest.
- **Neighbouring days are nearly the same.** A long crisis is one example, not 60.
- **Quiet wars.** Where nobody reports, tension is low.
- **Missed downloads look like calm.** Days without nearly all files are left out.

## What the page would show

An **Outlook** part on each country and pair, and a list of the largest changes:

> **Tension rises a level in 7 days: 18%.** Usually 6%.
> Why: bad news up for 5 days, more threats than normal.
> When we said about 20% before, it happened 17% of the time.

(The numbers are made up, to show the shape.) Always a chance, the usual chance beside it, the reasons, and the track record. Never "will happen".

## Order of work

| Stage | Result | Needs |
|---|---|---|
| 1. Keep more | `daily_mix`, `daily_tension` and `sanction_changes` start filling | Nothing |
| 2. Fetch history | **Done for countries**, weekly since 2020. Pairs are still missing | Reading the files again, for pairs |
| 3. Replay | An honest table: which outcomes can be predicted at all | Stage 2 |
| 4. First outcome | "Tension rises" live on country pages, with its track record | Passing stage 3 |
| 5. Pairs | Relations worsen or improve | Stage 4 |
| 6. Sanctions, war, growth | One at a time, only those that pass | A UCDP token for war |

Stage 3 may show that some outcomes cannot be predicted from news. That is a useful result, and it comes before any screen is designed.

## Decisions needed before building

1. **Start stage 1 now?** Recommended: every day without it is lost. Events could be fetched again later, but sanction changes could not.
2. **Add pairs to the archive?** Needed for stage 5. It means downloading the event files again, about 3 GB.
3. **Ask UCDP for a token?** Only needed for war.
