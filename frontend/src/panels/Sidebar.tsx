import type { CountryScore, TrackerEvent } from "../api";
import { Involved } from "../flags";
import { localTime } from "../format";
import { useTracker } from "../state";
import { CountrySearch } from "./CountrySearch";
import { EventSource, eventText, Symbol } from "./EventText";

type Props = {
  countries: CountryScore[] | undefined;
  feed: TrackerEvent[] | undefined;
};

export function Sidebar({ countries, feed }: Props) {
  return (
    <nav className="sidebar" aria-label="Countries and events">
      <CountrySearch countries={countries ?? []} />
      <Latest feed={feed} />
    </nav>
  );
}

function Latest({ feed }: Pick<Props, "feed">) {
  const { categories } = useTracker();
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
              <span>{eventText(e)}</span>
              <Involved countries={e.involved} />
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
