# Geopolitics: how professionals analyse it, and what this app should do

Researched 2026-12-29. This is also the spec for `docs/superpowers/plans/2026-12-29-advanced-geopolitics.md`.

**How far to trust this.** *Read* = I opened the source or its data. *Summary* = I saw only an abstract or search summary, so check the original before quoting it. This is a broad survey, not a systematic literature review.

## 1. The field, beginner to advanced

| Level | Topic | Core question |
|---|---|---|
| Beginner | States, borders, sovereignty, alliances | Who are the players? |
| Beginner | Geography: seas, straits, neighbours, resources | What does location allow or prevent? |
| Beginner | Reading the news: event, claim, source | Did it happen, and who says so? |
| Beginner | Conflict and cooperation | Is this talk or action? |
| Intermediate | Classical theory: Mahan (sea power), Mackinder (Heartland), Spykman (Rimland) | Which places matter most? |
| Intermediate | National power | Who can do what, in which domain? |
| Intermediate | Geoeconomics: sanctions, energy, trade, chokepoints | How is economic dependence used as pressure? |
| Intermediate | Country risk | How stable is this country, and why? |
| Intermediate | Deterrence, escalation, alignment | Are two states moving apart? |
| Advanced | Structured analysis | Which explanation survives the evidence? |
| Advanced | Warning and forecasting | What would we see first? How likely is it? |
| Advanced | Weaponized interdependence | Who controls the hubs of a network? |
| Advanced | Critical geopolitics | Who is framing the story, and why? |

Theory sources: [FPRI on classical geopolitics](https://www.fpri.org/article/2013/07/geopolitics-reborn/), [TNSR](https://tnsr.org/2023/09/rethinking-geopolitics-geography-as-an-aid-to-statecraft), [critical geopolitics](https://en.wikipedia.org/wiki/Critical_geopolitics) (all *summary*).

## 2. Professional methods

### Structured analysis (intelligence agencies)
The [US government Tradecraft Primer](https://www.cia.gov/resources/csi/static/955180a45afe3f5013772c313b16face/Tradecraft-Primer-apr09.pdf) (*read: contents and introduction*) lists twelve techniques:
- **Diagnostic:** key assumptions check, quality of information check, indicators or signposts of change, analysis of competing hypotheses (ACH).
- **Contrarian:** devil's advocacy, Team A/Team B, high-impact/low-probability, "What if?".
- **Imaginative:** brainstorming, outside-in thinking, red team, alternative futures.

**Do they work? Only partly shown.** [RAND](https://www.rand.org/pubs/research_reports/RR1408.html) (*summary*) found little systematic evaluation. A [2019 experiment with 50 analysts](https://strathprints.strath.ac.uk/69049/) (*summary*) found mixed evidence that ACH reduces confirmation bias, and that it may increase inconsistency. A [2024 study](https://link.springer.com/article/10.1186/s41235-024-00560-y) (*summary*) found less bias when hypotheses were rows and evidence columns, so the app uses that layout. The app offers ACH as a thinking aid and never presents its result as "the answer".

### Expressing uncertainty
US standard [ICD 203](https://irp.fas.org/dni/icd/icd-203.pdf) uses seven fixed likelihood terms. The directive itself would not download. A [2019 experiment](https://pmc.ncbi.nlm.nih.gov/articles/PMC6469752) (*read in part*) found readers' interpretation matched the standard 66% of the time when numbers were printed next to the words, against 32% without. **The app always prints the number beside the word.**

### Forecasting
The Good Judgment Project scored forecasts with the Brier score (0 is perfect). [Under an hour of training improved accuracy by 6 to 11%](https://dlab.sauder.ubc.ca/sjdm/journal/16/16511/jdm16511.html) (*summary*). [Frequent updating and comparison with similar past cases also went with better accuracy](https://aiimpacts.org/evidence-on-good-forecasting-practices-from-the-good-judgment-project/) (*summary*).

### Quantitative measures
- **News-based risk:** the [Geopolitical Risk index](https://www.matteoiacoviello.com/gpr.htm) (*read*) counts newspaper articles, and separates **threats** from **acts**.
- **Conflict forecasts:** [VIEWS](https://viewsforecasting.org/data/) (*read*), from Uppsala and PRIO, predicts battle deaths per country, 1 to 36 months ahead.
- **Relations between two states:** the [Goldstein scale](https://web.pdx.edu/~kinsella/jgscale.html) scores event types from -10 to +10. It [ignores casualties and takes few distinct values](https://arxiv.org/pdf/2210.03971) (*summary*). [UN voting positions](https://econpapers.repec.org/RePEc:sae:jocore:v:61:y:2017:i:2:p:430-456) measure alignment.
- **National power:** [Carnegie, 2026](https://carnegieendowment.org/research/2026/04/methods-of-national-power-analysis-pitfalls-and-best-practices) (*read*) advises separate domains over one total, and warns that "quantitative rankings and dashboards can provide false confidence."
- **Country risk:** [ICRG](https://gsg.uottawa.ca/data/icrg/icrgmethodology2019.pdf) (*summary*) uses 22 variables in political, financial and economic groups. It is a paid product; the app borrows the idea of separate groups, not its data.
- **Networks:** [Farrell and Newman](https://muse.jhu.edu/article/730804) (*summary*) describe how states controlling network hubs can watch others or cut them off.

### The biggest weakness in this app today
GDELT is machine-read news. [One study](https://news.northeastern.edu/2016/09/29/study-using-big-data-to-monitor-societal-events-shows-promise-but-the-coding-tech-needs-work) (*summary*) found only 21% of its reported protest events were real protests. That was 2016 and protests only, but it is why "Evidence check" comes first.

## 3. The 13 features

Usefulness is my judgement, for someone learning and following world events.

| # | Feature | What you get | Method | Useful | Main limit |
|---|---|---|---|---|---|
| 1 | Evidence check | "1 outlet" or "6 outlets" on every event | Quality of information check | 5/5 | More outlets does not prove it is true |
| 2 | Unusual activity | Countries far above their own normal | Warning analysis | 5/5 | Needs 7 full days of history |
| 3 | Learn | 18 short lessons, beginner to advanced, linked from the screens | Whole field | 5/5 | Text only |
| 4 | Relationship tracker | Any two countries: conflict and cooperation by day, plus UN alignment | Event data, UN votes | 5/5 | Shows coverage, not secret diplomacy |
| 5 | Conflict forecast | Chance of 25+ battle deaths per month, 1 to 36 months ahead | VIEWS | 5/5 | State-based conflict only |
| 6 | Watchlist and signposts | Follow countries; set "tell me if..." rules | Indicators | 5/5 | Alerts only while the app is running |
| 7 | Country profile and compare | Up to 4 countries, by domain, never one total | Power and risk analysis | 4/5 | Yearly data, one to two years old |
| 8 | Sanctions exposure | US-sanctioned names with an address there, by programme | Geoeconomics | 4/5 | US list only; an address is not guilt |
| 9 | Global risk barometer | World risk since 1985, threats against acts | GPR index | 4/5 | English-language newspapers |
| 10 | Chokepoint watch | 28 straits and canals, normal traffic, conflict news nearby | Sea power, interdependence | 4/5 | No live ship counts |
| 11 | Forecast journal | Write predictions with a %, get scored later | Brier score | 4/5 | Only pays off if used regularly |
| 12 | Analysis notebook | Test rival explanations against evidence, list assumptions | ACH, assumptions check | 3/5 | Takes effort; evidence it works is mixed |
| 13 | History maps | 20 world maps, 3000 BC to 2019: empires, colonies, and one power followed through time | Historical geography | 5/5 | Ancient borders are approximate |

## 4. Data sources, tested 2026-12-29

All of these answered without an account or key.

| Source | Used by | Updated | Terms | Result |
|---|---|---|---|---|
| VIEWS API | 5 | Monthly | CC BY-SA 4.0 | 191 countries x 36 months in one 1.1 MB call |
| GPR monthly `.xls` | 9, 7 | Monthly | CC BY | 2.7 MB, through Nov 2026, 44 countries |
| UN ideal points (Harvard Dataverse file 14098429) | 4 | Yearly | CC0 | 191 countries, through 2025 |
| OFAC `sdn.csv`, `add.csv` | 8 | Often | Not checked | 19,636 lines plus addresses |
| PortWatch chokepoints | 10 | Yearly averages | IMF special terms | 28 chokepoints |
| World Bank | 7 | Yearly | Not checked | GDP PPP, military spend, energy imports, political stability |
| UNHCR | 7 | Yearly | Not checked | Refugees and displaced people by origin |

**Rejected:** PortWatch *daily* ship counts (now ask for a token), UCDP (token), ACLED (account), ICRG (paid), alliance treaties (ATOP: coverage ends 2018 and no licence found), World Bank troop numbers (latest value 2020).

## 5. Rules the features must follow

1. Every number shows its source and its date or year.
2. Missing data says "No data", never 0 and never "calm".
3. Measured news, outside forecasts and your own judgements look different and are never added together.
4. No single "power" or "risk" total.
5. Every feature works offline from its last saved copy, marked with that copy's date.
6. Your own notes are never deleted automatically.
