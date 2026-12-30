import { type ReactNode, useEffect, useRef, useState } from "react";
import type { About, CountryRef } from "../api";
import { type Block, type BlockKey, BLOCKS } from "../blocks";
import { Flag } from "../flags";
import { fullDay } from "../format";
import { BackIcon } from "../icons";
import { KeyFacts, Relations, Score } from "../panels/CountryPanel";
import { Forecast } from "../panels/Forecast";
import { Loading } from "../panels/Loading";
import { Sanctions } from "../panels/Sanctions";
import { CountrySignposts, WatchButton } from "../panels/Signposts";
import { useAbout } from "../queries";
import { useTracker } from "../state";
import { goToBlock, neighbours, short } from "./facts";
import { Leaders } from "./Leaders";
import { Past } from "./Past";

type Props = { iso3: string; countries: CountryRef[] };

/** One country: who runs it, how it began, and the eight building blocks. */
export function CountryPage({ iso3, countries }: Props) {
  const { setSection, goTo } = useTracker();
  const { data: about, isPending, isError } = useAbout(iso3);
  const country = countries.find((c) => c.iso3 === iso3) ?? about;
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  return (
    <main className="page nation">
      <button className="back" onClick={() => setSection("countries")}>
        <BackIcon /> All countries
      </button>
      <header>
        <h2 ref={title} tabIndex={-1}>
          {country && <Flag iso2={country.iso2} />} {country?.name ?? iso3}
        </h2>
        {about?.long_name && about.long_name !== country?.name && <p className="muted">{about.long_name}</p>}
        <Score iso3={iso3} />
        <div className="actions">
          <WatchButton iso3={iso3} />
          <button className="secondary" onClick={() => goTo({ section: "monitor", selected: iso3 })}>
            Latest news
          </button>
        </div>
      </header>
      {isPending && <Loading label="Loading facts" rows={4} />}
      {isError && <p className="muted">Facts are unavailable right now. The live parts below still work.</p>}
      {about === null && <p className="muted">This app has no stored facts about this place. The live parts still work.</p>}
      {about && <Glance about={about} />}
      <Leaders iso3={iso3} />
      <Past key={iso3} iso3={iso3} />
      <BlockTrail />
      {BLOCKS.map((block) => (
        <BlockSection key={block.key} block={block} iso3={iso3} about={about ?? null} countries={countries} />
      ))}
      {about && (
        <p className="muted note">
          Facts: CIA World Factbook, in the public domain, as it stood on {fullDay(about.as_of)}. It has since closed, so
          they are no longer updated. The people, the forecast and the news come from sources that are.
        </p>
      )}
    </main>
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

const HALVES = [BLOCKS.slice(0, 4), BLOCKS.slice(4)];

/** The eight blocks on one line: a row of eight, or two rows of four on a phone. */
function BlockTrail() {
  return (
    <nav className="block-trail" aria-label="Building blocks">
      {HALVES.map((half, h) => (
        <ol key={half[0].key}>
          <svg viewBox="0 0 4 1" preserveAspectRatio="none" aria-hidden="true">
            <path
              d={`${h ? "M0 .5C.2 .5 .25 .4 .5 .4" : "M.5 .4"}C1 .4 1 .6 1.5 .6S2 .4 2.5 .4 3 .6 3.5 .6${h ? "" : "C3.75 .6 3.8 .5 4 .5"}`}
            />
          </svg>
          {half.map(({ key, label, Icon }) => (
            <li key={key}>
              <button onClick={() => goToBlock(key)}>
                <span className="disc">
                  <Icon />
                </span>
                {label}
              </button>
            </li>
          ))}
        </ol>
      ))}
    </nav>
  );
}

type BlockProps = { block: Block; iso3: string; about: About | null; countries: CountryRef[] };

function BlockSection({ block: { key, label, about: meaning, Icon }, iso3, about, countries }: BlockProps) {
  const rows = about?.blocks[key] ?? [];
  return (
    <section id={`block-${key}`} className="block" aria-label={label}>
      <header>
        <Icon />
        <h2>{label}</h2>
        <p>{meaning}</p>
      </header>
      {key === "history" && about?.background && (
        <div className="prose">
          <LongText text={about.background} most={700} />
        </div>
      )}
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
    </section>
  );
}

/** What each block has beyond stored facts: live figures and the tool that goes with it. */
function Live({ block, iso3 }: { block: BlockKey; iso3: string }) {
  const { goTo, openPage } = useTracker();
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
        <Relations iso3={iso3} open={openPage} />
        <Sanctions iso3={iso3} />
      </>
    ),
  };
  return <div className="live">{parts[block]}</div>;
}

function Neighbours({ text, countries }: { text: string; countries: CountryRef[] }) {
  const { openPage } = useTracker();
  return (
    <ul className="neighbours">
      {neighbours(text, countries).map(({ country, text: km }) => (
        <li key={country?.iso3 ?? km}>
          {country && (
            <button onClick={() => openPage(country.iso3)}>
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
        <button className="learn-link" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show less" : "Show all"}
        </button>
      )}
    </>
  );
}

