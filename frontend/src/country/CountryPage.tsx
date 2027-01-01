import { type ReactNode, useState } from "react";
import type { About, CountryRef } from "../api";
import { type BlockKey, BLOCKS } from "../blocks";
import { RED } from "../categories";
import { LineChart } from "../charts/LineChart";
import { Flag } from "../flags";
import { fullDay, monthLabel } from "../format";
import { HeadlineList, Mix, Relations, Score, TopEvents } from "../panels/CountryParts";
import { Forecast } from "../panels/Forecast";
import { Loading } from "../panels/Loading";
import { Modal } from "../panels/Modal";
import { PeopleNow } from "../panels/PeopleNow";
import { Sanctions } from "../panels/Sanctions";
import { CountrySignposts } from "../panels/Signposts";
import { useAbout, usePast, useSeries } from "../queries";
import { useTracker } from "../state";
import { CountryTabs } from "./CountryTabs";
import { Facts, LongText } from "./FactSheet";
import { Trade } from "./figures/Bars";
import { Companies } from "./figures/Companies";
import { Figures, Sectors } from "./figures/Figures";
import { FIGURES } from "./figures/model";
import { shares } from "./figures/shares";
import { Timeline } from "./history/Timeline";
import { Leaders } from "./Leaders";
import { Past } from "./Past";
import { PlacesMap } from "./places/PlacesMap";
import { Power } from "./power/Power";
import { ResourceSites } from "./resources/ResourceSites";
import { categoryOf } from "./tabs";

type Props = { iso3: string; countries: CountryRef[] };

/** One country over the globe, in five categories. Only the open part asks for its data. */
export function CountryPage({ iso3, countries }: Props) {
  const { tab, select } = useTracker();
  const [year, setYear] = useState<number | null>(null); // shared by the parts that look back
  const { data: about } = useAbout(iso3);
  const country = countries.find((c) => c.iso3 === iso3) ?? about;
  const name = country?.name ?? iso3;
  const past = { iso3, year, onYear: setYear };
  const block = BLOCKS.find((b) => b.key === tab);
  return (
    <Modal title={name} mark={country && <Flag iso2={country.iso2} />} wide part={tab} tools={<CountryTabs />} onClose={() => select(null)}>
      <div id="country-tab" className="nation" role="tabpanel" aria-labelledby={`tab-${categoryOf(tab).key}`} tabIndex={-1}>
        {tab === "overview" && <Overview iso3={iso3} />}
        {tab === "news" && <div className="columns"><TopEvents iso3={iso3} /><HeadlineList iso3={iso3} /></div>}
        {tab === "events" && <Past {...past} show="events" />}
        {tab === "people" && <><Leaders iso3={iso3} /><div className="columns"><PeopleNow iso3={iso3} /><Past {...past} show="people" /></div></>}
        {block && <BlockPart block={block.key} iso3={iso3} name={name} countries={countries} />}
      </div>
    </Modal>
  );
}

function Overview({ iso3 }: { iso3: string }) {
  const { data: about } = useAbout(iso3);
  return (
    <>
      {about?.long_name && about.long_name !== about.name && <p className="muted">{about.long_name}</p>}
      <Score iso3={iso3} />
      <FactsState iso3={iso3} />
      {about && <Glance about={about} />}
      <Mix iso3={iso3} />
    </>
  );
}

/** Says so while the stored facts load, or when there are none. */
function FactsState({ iso3 }: { iso3: string }) {
  const { data: about, isPending, isError } = useAbout(iso3);
  if (isPending) return <Loading label="Loading facts" rows={4} />;
  if (isError) return <p className="muted">Facts are unavailable right now. The live parts still work.</p>;
  return about === null ? <p className="muted">This app has no stored facts about this place. The live parts still work.</p> : null;
}

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Glance({ about }: { about: About }) {
  const rows = [
    ["Form of government", upper(about.government)],
    ["Capital", about.capital],
    ["Founded", about.founded],
  ];
  return (
    <div role="group" aria-label="At a glance">
      <dl className="glance">
        {rows
          .filter(([, text]) => text)
          .map(([label, text]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <LongText text={text} most={120} />
              </dd>
            </div>
          ))}
      </dl>
    </div>
  );
}

/** Stored facts that a yearly figure repeats, with that figure. */
const IN_FIGURES: Record<string, string> = { Unemployment: "jobless", "Military spending": "military_share", "Internet users": "online" };
const TRADE = ["Sells", "Sells to", "Buys", "Buys from"];

/** One building block: its pictures first, then what is stored about it. */
function BlockPart({ block, iso3, name, countries }: { block: BlockKey; iso3: string; name: string; countries: CountryRef[] }) {
  const { goTo, openCompare } = useTracker();
  const { data: about } = useAbout(iso3);
  const rows = about?.blocks[block] ?? [];
  const row = (label: string) => rows.find(([l]) => l === label)?.[1];
  const rank = (metric: string, text: string) => (
    <button className="secondary" onClick={() => goTo({ section: "globe", layer: "rankings", metric })}>{text}</button>
  );
  const pictures: Record<BlockKey, ReactNode> = {
    geography: <><PlacesMap key={iso3} iso3={iso3} name={name} /><Figures iso3={iso3} block="geography" /></>,
    power: about?.system && <Power about={about} />,
    economics: <><Figures iso3={iso3} block="economics" /><TradeParts iso3={iso3} row={row} countries={countries} /></>,
    security: <><Figures iso3={iso3} block="security" /><div className="columns"><Forecast iso3={iso3} /><ConflictNews iso3={iso3} /></div></>,
    resources: <ResourceSites iso3={iso3} name={name} />,
    technology: <><Companies iso3={iso3} /><Figures iso3={iso3} block="technology" /></>,
    history: <Timeline iso3={iso3} />,
    relations: <div className="columns"><Relations iso3={iso3} /><Sanctions iso3={iso3} /></div>,
  };
  const next: Record<BlockKey, ReactNode> = {
    geography: rank("area", "Rank countries by size"),
    power: rank("voice", "Rank countries by say in government"),
    economics: <>{rank("gdp", "Rank countries by economy")}<button className="secondary" onClick={() => openCompare([iso3])}>Compare with other countries</button></>,
    security: <CountrySignposts iso3={iso3} />,
    resources: rank("rents", "Rank countries by resource income"),
    technology: rank("research", "Rank countries by research"),
    history: <button className="secondary" onClick={() => goTo({ section: "history" })}>See borders change on the maps</button>,
    relations: null,
  };
  return (
    <>
      {pictures[block]}
      <FactsState iso3={iso3} />
      {block === "history" && about?.background && (
        <details className="more-facts"><summary>The story in short</summary><div className="prose"><LongText text={about.background} most={700} /></div></details>
      )}
      {rows.length > 0 && (block in FIGURES
        ? <FactsBesideFigures iso3={iso3} rows={rows.filter(([l]) => !TRADE.includes(l))} countries={countries} />
        : <Facts rows={rows} countries={countries} />)}
      <div className="live">{next[block]}</div>
      {about && rows.length > 0 && <p className="muted note">Facts: CIA World Factbook, {fullDay(about.as_of)}. It has closed and is no longer updated.</p>}
    </>
  );
}

/** Without the facts that the yearly figures already show, when there are figures. */
function FactsBesideFigures({ iso3, rows, countries }: { iso3: string; rows: [string, string][]; countries: CountryRef[] }) {
  const { data } = useSeries(iso3);
  return <Facts rows={rows.filter(([label]) => !data?.figures[IN_FIGURES[label]])} countries={countries} />;
}

function TradeParts({ iso3, row, countries }: { iso3: string; row: (label: string) => string | undefined; countries: CountryRef[] }) {
  const to = shares(row("Sells to") ?? "");
  const from = shares(row("Buys from") ?? "");
  const most = Math.max(1, ...[to, from].flatMap((s) => s?.parts.map((p) => p.percent) ?? []));
  return (
    <div className="share-grid">
      <Sectors iso3={iso3} />
      {to && <Trade iso3={iso3} title="Sells to" parts={to.parts} year={to.year} what={row("Sells")} countries={countries} most={most} />}
      {from && <Trade iso3={iso3} title="Buys from" parts={from.parts} year={from.year} what={row("Buys")} countries={countries} most={most} />}
    </div>
  );
}

function ConflictNews({ iso3 }: { iso3: string }) {
  const { data } = usePast(iso3);
  if (!data?.months.length) return null;
  return (
    <section aria-label="Bad news since 2020">
      <h3>Bad news since 2020</h3>
      <p className="muted">Violence, threats and pressure on a normal day.</p>
      <LineChart
        label="Bad news on a normal day, by month" labels={data.months.map((m) => monthLabel(m.month))}
        series={[{ name: "Bad news", color: RED, values: data.months.map((m) => m.bad) }]}
      />
    </section>
  );
}
