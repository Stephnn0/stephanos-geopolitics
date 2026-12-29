import type { CountryScore, TrackerEvent } from "../api";
import { localTime, signed } from "../format";
import { useTracker } from "../state";
import { CountrySearch } from "./CountrySearch";
import { EventSource, eventText, Symbol } from "./EventText";
import { biggestMoves, hoursNeeded } from "./moves";

type Props = {
  countries: CountryScore[] | undefined;
  feed: TrackerEvent[] | undefined;
  coverageHours: number | undefined;
};

export function Sidebar({ countries, feed, coverageHours }: Props) {
  return (
    <nav className="sidebar" aria-label="Countries and events">
      <CountrySearch countries={countries ?? []} />
      <Moves countries={countries} coverageHours={coverageHours} />
      <Latest feed={feed} />
    </nav>
  );
}

function Moves({ countries, coverageHours }: Omit<Props, "feed">) {
  const { window, flyTo } = useTracker();
  if (!countries || coverageHours === undefined) return null;
  const needed = hoursNeeded(window, coverageHours);
  const moves = needed ? [] : biggestMoves(countries);
  return (
    <section aria-label="Biggest moves">
      <h2>Biggest moves</h2>
      {needed > 0 && <p className="muted">Needs {needed} more hours of history.</p>}
      {!needed && !moves.length && <p className="muted">No country with 30 or more events has changed.</p>}
      <ol className="moves">
        {moves.map((c) => (
          <li key={c.iso3}>
            <button onClick={() => flyTo(c.iso3)}>
              <span>{c.name}</span>
              <span className="number">{signed(c.change)}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Latest({ feed }: Pick<Props, "feed">) {
  const { categories, flyTo } = useTracker();
  return (
    <section aria-label="Latest events" className="latest">
      <h2>Latest events</h2>
      {categories.length === 0 ? (
        <p className="muted">No categories selected.</p>
      ) : (
        <ul className="items">
          {feed?.map((e) => (
            <li key={e.id}>
              <Symbol category={e.category} />
              <button onClick={() => flyTo(e.iso3)}>{eventText(e)}</button>
              <small>
                <time dateTime={e.added_at}>{localTime(e.added_at)}</time>, <EventSource event={e} />
              </small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
