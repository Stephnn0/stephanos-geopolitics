import { useState } from "react";
import type { Past as PastData, PastDetail, PastEvent, PastYear } from "../api";
import { BLUE, moodOf, RED } from "../categories";
import { LineChart } from "../charts/LineChart";
import { LEVELS, levelOf } from "../colors";
import { Involved } from "../flags";
import { fullDay, monthLabel } from "../format";
import { AddToAnalysis, EventSource, eventText, MoodLabel, Symbol } from "../panels/EventText";
import { Loading } from "../panels/Loading";
import { Logo } from "../panels/Logo";
import { MoodBar } from "../panels/MoodBar";
import { usePast, usePastYear } from "../queries";

const TOP = 6;
const AMBER = LEVELS[2].color;

type Props = { iso3: string; show: "events" | "people" | "websites"; year: number | null; onYear: (year: number) => void };
const TITLE = { events: "The news since 2020", people: "People named most since 2020", websites: "Websites behind the main events" };

/** What the archive holds about a country, one kind of thing and one year at a time. */
export function Past({ iso3, show, year: chosen, onYear }: Props) {
  const { data, isPending } = usePast(iso3);
  const years = data?.years ?? [];
  const year = years.find((y) => y.year === chosen) ?? years.at(-1);
  return (
    <section className="past" aria-label={TITLE[show]}>
      <h3>{TITLE[show]}</h3>
      {!data && isPending && <Loading label="Loading past news" rows={5} />}
      {!data && !isPending && <p className="muted">Past news could not be loaded.</p>}
      {data && !year && (
        <p className="muted">
          No past news about this country is stored. If you have not fetched the archive yet, run <code>make past</code>.
        </p>
      )}
      {data && year && (
        <>
          {show === "events" && <Charts past={data} />}
          <div className="segments" role="group" aria-label="Year">
            {years.map((y) => (
              <button key={y.year} aria-pressed={y === year} onClick={() => onYear(y.year)}>
                {y.year}
              </button>
            ))}
          </div>
          <Year key={year.year} iso3={iso3} show={show} year={year} />
        </>
      )}
    </section>
  );
}

function Charts({ past: { months } }: { past: PastData }) {
  const labels = months.map((m) => monthLabel(m.month));
  return (
    <>
      <p className="muted">
        From one day a week, so counts are about a seventh of all news. Fair for comparing years.
      </p>
      <div className="past-charts">
        <div>
          <h4>Events on a normal day</h4>
          <LineChart
            label="Events on a normal day, by month"
            labels={labels}
            series={[
              { name: "Bad news", color: RED, values: months.map((m) => m.bad) },
              { name: "Good news", color: BLUE, values: months.map((m) => m.good) },
            ]}
          />
        </div>
        <div>
          <h4>Tension, the share that is bad</h4>
          <LineChart
            label="Tension by month"
            labels={labels}
            series={[{ name: "Tension", color: AMBER, values: months.map((m) => m.score) }]}
            format={(v) => v.toFixed(0)}
          />
        </div>
      </div>
      <p className="muted note">
        Look at both. When a war starts, good and bad news often rise together, because talks and aid are news too.
        Then the amount jumps and tension hardly moves.
      </p>
    </>
  );
}

function Year({ iso3, show, year }: { iso3: string; show: Props["show"]; year: PastYear }) {
  const { data, isPending } = usePastYear(iso3, year.year);
  return (
    <>
      {show === "events" && <Tension year={year} />}
      {!data && (isPending ? <Loading label={`Loading ${year.year}`} rows={6} /> : <p className="muted">This year could not be loaded.</p>)}
      {data && (show === "events" ? <MainEvents year={year.year} events={data.events} />
        : show === "people" ? <People year={year.year} people={data.people} />
        : <Websites year={year.year} websites={data.websites} />)}
    </>
  );
}

function Tension({ year: { score, events, conflicts } }: { year: PastYear }) {
  const tension = score === null ? null : Math.round(score);
  return (
    <>
      <p>
        <strong>{tension === null ? "Not enough news to work out tension." : `Tension ${tension}, ${levelOf(tension).label}`}</strong>
      </p>
      <MoodBar bad={conflicts} events={events} />
    </>
  );
}

function People({ year, people }: { year: number; people: PastDetail["people"] }) {
  if (people.length === 0) return <p className="muted">No people are stored for {year}.</p>;
  return (
    <>
      <ol className="people" aria-label={`People named most in ${year}`}>
        {people.map((p) => (
          <li key={p.name}>
            <span>{p.name}</span>
            <small>{p.weeks === 1 ? "1 week" : `${p.weeks} weeks`}</small>
          </li>
        ))}
      </ol>
      <p className="muted note">
        Found by computer, so some are mistakes or only mentioned. The archive leaves out a few leaders
        completely: Emmanuel Macron, Xi Jinping, Kim Jong Un, Mohammed bin Salman and Rishi Sunak.
      </p>
    </>
  );
}

function Websites({ year, websites }: { year: number; websites: PastDetail["websites"] }) {
  if (websites.length === 0) return <p className="muted">No websites are stored for {year}.</p>;
  return (
    <ol className="people" aria-label={`Websites in ${year}`}>
      {websites.map((w) => (
        <li key={w.domain}>
          <span>
            <Logo domain={w.domain} name={w.domain} /> {w.domain}
          </span>
          <small>{w.events === 1 ? "1 event" : `${w.events} events`}</small>
        </li>
      ))}
    </ol>
  );
}

function MainEvents({ year, events }: { year: number; events: PastEvent[] }) {
  const [all, setAll] = useState(false);
  if (events.length === 0) return <p className="muted">No events are stored for {year}.</p>;
  return (
    <section className="past-events" aria-label={`Main events of ${year}`}>
      <h4>Main events of {year}</h4>
      <ul className="items">
        {(all ? events : events.slice(0, TOP)).map((e) => (
          <li key={e.id} data-mood={moodOf(e.category)}>
            <Symbol category={e.category} />
            <MoodLabel category={e.category} />
            <span>{eventText(e)}</span>
            <Involved countries={e.involved} />
            {e.people.length > 0 && <small>Named: {e.people.join(", ")}</small>}
            <small>
              <time dateTime={e.day}>{fullDay(e.day)}</time>, <EventSource event={e} /> <AddToAnalysis event={e} />
            </small>
          </li>
        ))}
      </ul>
      {events.length > TOP && (
        <button className="more" onClick={() => setAll(!all)}>
          {all ? `Show top ${TOP}` : `Show all ${events.length}`}
        </button>
      )}
    </section>
  );
}
