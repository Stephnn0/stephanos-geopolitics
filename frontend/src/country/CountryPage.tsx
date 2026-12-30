import { type ReactNode, useState } from "react";
import type { About, CountryRef } from "../api";
import { type Block, type BlockKey, BLOCKS } from "../blocks";
import { Flag } from "../flags";
import { fullDay } from "../format";
import { HeadlineList, KeyFacts, Mix, Relations, Score, TopEvents } from "../panels/CountryParts";
import { Forecast } from "../panels/Forecast";
import { Loading } from "../panels/Loading";
import { Modal } from "../panels/Modal";
import { PeopleNow } from "../panels/PeopleNow";
import { Sanctions } from "../panels/Sanctions";
import { CountrySignposts } from "../panels/Signposts";
import { useAbout } from "../queries";
import { useTracker } from "../state";
import { CountryTabs } from "./CountryTabs";
import { neighbours, short } from "./facts";
import { Leaders } from "./Leaders";
import { Past } from "./Past";
import { Power } from "./power/Power";

type Props = { iso3: string; countries: CountryRef[] };

/** One country over the globe, split into tabs. Only the open tab asks for its data. */
export function CountryPage({ iso3, countries }: Props) {
  const { tab, select } = useTracker();
  const [year, setYear] = useState<number | null>(null); // shared by the tabs that look back
  const { data: about } = useAbout(iso3);
  const country = countries.find((c) => c.iso3 === iso3) ?? about;
  const past = { iso3, year, onYear: setYear };
  const block = BLOCKS.find((b) => b.key === tab);
  return (
    <Modal
      title={country?.name ?? iso3} mark={country && <Flag iso2={country.iso2} />} wide part={tab}
      tools={<CountryTabs />} onClose={() => select(null)}
    >
      <div id="country-tab" className="nation" role="tabpanel" aria-labelledby={`tab-${tab}`} tabIndex={-1}>
        {tab === "overview" && <Overview iso3={iso3} />}
        {tab === "news" && <div className="columns"><TopEvents iso3={iso3} /><HeadlineList iso3={iso3} /></div>}
        {tab === "events" && <Past {...past} show="events" />}
        {tab === "people" && <><Leaders iso3={iso3} /><div className="columns"><PeopleNow iso3={iso3} /><Past {...past} show="people" /></div></>}
        {tab === "sources" && <><Past {...past} show="websites" /><FactsSource about={about} /></>}
        {block && <BlockSection block={block} iso3={iso3} countries={countries} />}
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

function FactsSource({ about }: { about: About | null | undefined }) {
  if (!about) return null;
  return (
    <section aria-label="Country facts">
      <h3>Country facts</h3>
      <p>
        The CIA World Factbook, in the public domain, as it stood on {fullDay(about.as_of)}. It has since closed, so these
        are no longer updated. The people, the forecast and the news come from sources that are.
      </p>
    </section>
  );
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
                <LongText text={text} />
              </dd>
            </div>
          ))}
      </dl>
    </div>
  );
}

type BlockProps = { block: Block; iso3: string; countries: CountryRef[] };

function BlockSection({ block: { key, about: meaning }, iso3, countries }: BlockProps) {
  const { data: about } = useAbout(iso3);
  const rows = about?.blocks[key] ?? [];
  return (
    <>
      <p className="muted">{meaning}</p>
      <FactsState iso3={iso3} />
      {key === "history" && about?.background && (
        <div className="prose">
          <LongText text={about.background} most={700} />
        </div>
      )}
      {key === "power" && about?.system && <Power about={about} />}
      {about && rows.length === 0 && <p className="muted">No facts are stored for this block.</p>}
      {rows.length > 0 && (
        <dl className="fact-list">
          {rows.map(([name, text]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>
                {name === "Neighbours" ? <Neighbours text={text} countries={countries} /> : <LongText text={text} />}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <Live block={key} iso3={iso3} />
    </>
  );
}

/** What each block has beyond stored facts: live figures and the tool that goes with it. */
function Live({ block, iso3 }: { block: BlockKey; iso3: string }) {
  const { goTo } = useTracker();
  const rank = (metric: string, text: string) => (
    <button className="secondary" onClick={() => goTo({ section: "world", worldView: "rankings", metric })}>
      {text}
    </button>
  );
  const parts: Record<BlockKey, ReactNode> = {
    geography: rank("area", "Rank countries by size"),
    power: rank("voice", "Rank countries by say in government"),
    economics: <KeyFacts iso3={iso3} />,
    security: (
      <>
        <Forecast iso3={iso3} />
        <CountrySignposts iso3={iso3} />
      </>
    ),
    resources: rank("rents", "Rank countries by resource income"),
    technology: rank("research", "Rank countries by research"),
    history: (
      <button className="secondary" onClick={() => goTo({ section: "history" })}>
        See borders change on the maps
      </button>
    ),
    relations: (
      <>
        <Relations iso3={iso3} />
        <Sanctions iso3={iso3} />
      </>
    ),
  };
  return <div className="live">{parts[block]}</div>;
}

function Neighbours({ text, countries }: { text: string; countries: CountryRef[] }) {
  const { visit } = useTracker();
  return (
    <ul className="neighbours">
      {neighbours(text, countries).map(({ country, text: km }) => (
        <li key={country?.iso3 ?? km}>
          {country && (
            <button onClick={() => visit(country.iso3)}>
              <Flag iso2={country.iso2} /> {country.name}
            </button>
          )}{" "}
          <small>{km}</small>
        </li>
      ))}
    </ul>
  );
}

function LongText({ text, most = 260 }: { text: string; most?: number }) {
  const [all, setAll] = useState(false);
  const start = short(text, most);
  return (
    <>
      {(all || !start ? text : start).split("\n").map((line, i) => (
        <p key={i}>{line}</p>
      ))}
      {start && (
        <button className="text-link" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show less" : "Show all"}
        </button>
      )}
    </>
  );
}
