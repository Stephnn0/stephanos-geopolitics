import { useState } from "react";
import type { PastEvent, PastYear } from "../api";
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

const TOP = 10;
const AMBER = LEVELS[2].color;

/** What the archive holds about a country: tension by month, then one year at a time. */
export function Past({ iso3 }: { iso3: string }) {
  const { data, isPending } = usePast(iso3);
  const [chosen, setChosen] = useState<number | null>(null);
  const labels = (data?.months ?? []).map((m) => monthLabel(m.month));
  const years = data?.years ?? [];
  const year = years.find((y) => y.year === chosen) ?? years.at(-1);
  return (
    <section className="past" aria-label="The news since 2020">
      <h3>The news since 2020</h3>
      {!data && isPending && <Loading label="Loading past news" rows={5} />}
      {!data && !isPending && <p className="muted">Past news could not be loaded.</p>}
      {data && !year && (
        <p className="muted">
          No past news about this country is stored. If you have not fetched the archive yet, run <code>make past</code>.
        </p>
      )}
      {data && year && (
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
                  { name: "Bad news", color: RED, values: data.months.map((m) => m.bad) },
                  { name: "Good news", color: BLUE, values: data.months.map((m) => m.good) },
                ]}
              />
            </div>
            <div>
              <h4>Tension, the share that is bad</h4>
              <LineChart
                label="Tension by month"
                labels={labels}
                series={[{ name: "Tension", color: AMBER, values: data.months.map((m) => m.score) }]}
                format={(v) => v.toFixed(0)}
              />
            </div>
          </div>
          <p className="muted note">
            Look at both. When a war starts, good and bad news often rise together, because talks and aid are news too.
            Then the amount jumps and tension hardly moves.
          </p>
          <div className="segments" role="group" aria-label="Year">
            {years.map((y) => (
              <button key={y.year} aria-pressed={y === year} onClick={() => setChosen(y.year)}>
                {y.year}
              </button>
            ))}
          </div>
          <Year key={year.year} iso3={iso3} year={year} />
        </>
      )}
    </section>
  );
}

function Year({ iso3, year: { year, score, events, conflicts } }: { iso3: string; year: PastYear }) {
  const { data, isPending } = usePastYear(iso3, year);
  const tension = score === null ? null : Math.round(score);
  return (
    <>
      <p>
        <strong>{tension === null ? "Not enough news to work out tension." : `Tension ${tension}, ${levelOf(tension).label}`}</strong>
      </p>
      <MoodBar bad={conflicts} events={events} />
      {!data && (isPending ? <Loading label={`Loading ${year}`} rows={6} /> : <p className="muted">This year could not be loaded.</p>)}
      {data && (
        <div className="past-year">
          {data.people.length > 0 && (
            <section aria-label={`People named most in ${year}`}>
              <h4>People named most in {year}</h4>
              <ol className="people">
                {data.people.map((p) => (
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
            </section>
          )}
          {data.websites.length > 0 && (
            <section aria-label="Websites">
              <h4>Websites behind the main events</h4>
              <ol className="people">
                {data.websites.map((w) => (
                  <li key={w.domain}>
                    <span>
                      <Logo domain={w.domain} name={w.domain} /> {w.domain}
                    </span>
                    <small>{w.events === 1 ? "1 event" : `${w.events} events`}</small>
                  </li>
                ))}
              </ol>
            </section>
          )}
          <MainEvents year={year} events={data.events} />
        </div>
      )}
    </>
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
