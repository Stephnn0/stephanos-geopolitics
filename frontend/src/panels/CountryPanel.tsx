import { type ReactNode, useEffect, useRef } from "react";
import type { Pair } from "../api";
import { CATEGORIES, moodOf } from "../categories";
import { levelOf, needsDarkText } from "../colors";
import { Flag, Involved } from "../flags";
import { ago, amount, signed } from "../format";
import { CloseIcon } from "../icons";
import { useCountry, useFacts, useHeadlines, useNow } from "../queries";
import { useTracker } from "../state";
import { AddToAnalysis, EventSource, eventText, MoodLabel, Outlets, Symbol } from "./EventText";
import { MoodBar } from "./MoodBar";
import { Forecast } from "./Forecast";
import { WINDOW_LABEL } from "./labels";
import { PeopleNow } from "./PeopleNow";
import { Sanctions } from "./Sanctions";
import { CountrySignposts, WatchButton } from "./Signposts";
import { SourceLink } from "./SourceLink";

export function CountryPanel({ iso3, name }: { iso3: string; name: string }) {
  const panel = useRef<HTMLElement>(null);

  // On open, move focus in; on close, put it back where the person was.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollTo?.(0, 0);
  }, [iso3]);

  return (
    <aside
      ref={panel}
      tabIndex={-1}
      className="country"
      aria-label={name}
      role="dialog"
      aria-modal="true"
    >
      <Header iso3={iso3} name={name} />
      <Mix iso3={iso3} />
      <Forecast iso3={iso3} />
      <HeadlineList iso3={iso3} />
      <TopEvents iso3={iso3} />
      <PeopleNow iso3={iso3} />
      <Relations iso3={iso3} />
      <CountrySignposts iso3={iso3} />
      <Sanctions iso3={iso3} />
      <KeyFacts iso3={iso3} />
    </aside>
  );
}

function Header({ iso3, name }: { iso3: string; name: string }) {
  const { select, openPage } = useTracker();
  const { data, isError } = useCountry(iso3);
  return (
    <header>
      <button className="close" aria-label="Close country panel" onClick={() => select(null)}>
        <CloseIcon />
      </button>
      <h2>
        {data && <Flag iso2={data.iso2} />} {name}
      </h2>
      <div className="actions">
        <WatchButton iso3={iso3} />
        <button className="secondary" onClick={() => openPage(iso3)}>
          Full country page
        </button>
      </div>
      {isError && !data && <p className="muted">Could not load this country. Retrying with the next update.</p>}
      <Score iso3={iso3} />
    </header>
  );
}

/** How tense the news about a country is, in the period chosen on Today. */
export function Score({ iso3 }: { iso3: string }) {
  const { window } = useTracker();
  const { data } = useCountry(iso3);
  return (
    <>
      {data && data.score === null && (
        <p className="muted">
          <strong>Not enough data</strong>
          <br />
          Fewer than 10 events in the last {WINDOW_LABEL[window]}.
        </p>
      )}
      {data && data.score !== null && (
        <p className="score">
          <strong className={needsDarkText(Math.round(data.score)) ? "dark-text" : ""} style={{ background: levelOf(Math.round(data.score)).color }}>
            {data.score.toFixed(0)}
          </strong>
          <span>
            <b>{levelOf(Math.round(data.score)).label} tension</b>
            <br />
            {data.change === null
              ? "Not enough history to show a change"
              : `${signed(data.change)} against the previous ${WINDOW_LABEL[window]}`}
          </span>
        </p>
      )}
      {data && data.events > 0 && <MoodBar bad={data.conflicts} events={data.events} />}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export function Mix({ iso3 }: { iso3: string }) {
  const { data } = useCountry(iso3);
  if (!data) return null;
  const most = Math.max(1, ...Object.values(data.mix));
  return (
    <Section title="Event mix">
      <ul className="mix">
        {CATEGORIES.map((c) => (
          <li key={c.key}>
            <span>{c.label}</span>
            <span className="bar">
              <i style={{ width: `${(100 * data.mix[c.key]) / most}%`, background: c.color }} />
            </span>
            <span className="number">{data.mix[c.key].toLocaleString()}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function HeadlineList({ iso3 }: { iso3: string }) {
  const { data, isPending } = useHeadlines(iso3);
  const now = useNow();
  return (
    <Section title="Headlines">
      {isPending ? (
        <p className="muted">Loading headlines. This can take a few seconds.</p>
      ) : data?.status !== "ok" ? (
        <p className="muted">Headlines are unavailable right now. Source links below still work.</p>
      ) : data.articles.length === 0 ? (
        <p className="muted">No English-language headlines in the last 3 days.</p>
      ) : (
        <ul className="items">
          {data.articles.slice(0, 8).map((a) => (
            <li key={a.url}>
              <SourceLink url={a.url}>{a.title}</SourceLink>
              <small>
                {a.domain}, {ago(a.seen_at, now)}
              </small>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function TopEvents({ iso3 }: { iso3: string }) {
  const { data } = useCountry(iso3);
  if (!data) return null;
  return (
    <Section title="Top events">
      {data.top_events.length === 0 && (
        <p className="muted">
          {data.events ? "No events match the selected categories." : "No events in this time window."}
        </p>
      )}
      <ul className="items">
        {data.top_events.map((e) => (
          <li key={e.id} data-mood={moodOf(e.category)}>
            <Symbol category={e.category} />
            <MoodLabel category={e.category} />
            <span>{eventText(e)}</span>
            <Involved countries={e.involved} />
            <small>
              <EventSource event={e} />, <Outlets count={e.outlets} />, {e.mentions.toLocaleString()} mentions{" "}
              <AddToAnalysis event={e} />
            </small>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** `open` says what choosing another country does; by default this panel moves to it. */
export function Relations({ iso3, open }: { iso3: string; open?: (iso3: string) => void }) {
  const { data } = useCountry(iso3);
  if (!data) return null;
  const { hostile, friendly } = data;
  return (
    <Section title="Relations">
      {hostile.length + friendly.length === 0 && (
        <p className="muted">No other country appears in 5 or more events with this one.</p>
      )}
      {hostile.length > 0 && <Pairs title="Most hostile" open={open} iso3={iso3} pairs={hostile} />}
      {friendly.length > 0 && <Pairs title="Most cooperative" open={open} iso3={iso3} pairs={friendly} />}
      {hostile.length + friendly.length > 0 && (
        <p className="muted note">Average event tone from −10 (hostile) to +10 (cooperative).</p>
      )}
    </Section>
  );
}

type PairsProps = { title: string; iso3: string; pairs: Pair[]; open?: (iso3: string) => void };

function Pairs({ title, iso3, pairs, open }: PairsProps) {
  const { select, openPair } = useTracker();
  return (
    <>
      <h4>{title}</h4>
      <ul className="pairs">
        {pairs.map((p) => (
          <li key={p.iso3}>
            <button onClick={() => (open ?? select)(p.iso3)}>
              <Flag iso2={p.iso2} /> {p.name}
            </button>
            <button className="learn-link" aria-label={`History with ${p.name}`} onClick={() => openPair(iso3, p.iso3)}>
              {p.events.toLocaleString()} events
            </button>
            <span className="number">{signed(p.avg_goldstein)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

export function KeyFacts({ iso3 }: { iso3: string }) {
  const { data, isPending } = useFacts(iso3);
  const { openCompare } = useTracker();
  return (
    <Section title="Key facts">
      {!data?.length && (
        <p className="muted">
          {isPending
            ? "Loading key facts."
            : data
              ? "The World Bank has no figures for this country."
              : "Key facts are unavailable right now."}
        </p>
      )}
      <dl className="facts">
        {data?.map((f) => (
          <div key={f.label}>
            <dt>{f.label}</dt>
            <dd>
              {amount(f.value, f.unit)} <small>{f.year}</small>
            </dd>
          </div>
        ))}
      </dl>
      <button className="learn-link" onClick={() => openCompare([iso3])}>
        Compare with other countries
      </button>
    </Section>
  );
}
