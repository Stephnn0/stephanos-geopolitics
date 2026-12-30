import type { TrackerEvent } from "../api";
import { moodOf } from "../categories";
import { Involved } from "../flags";
import { localTime } from "../format";
import { LearnLink } from "../learn/LearnLink";
import { useTracker } from "../state";
import { CategoryFilter } from "./CategoryFilter";
import { Loading } from "./Loading";
import { AddToAnalysis, EventSource, eventText, MoodLabel, Outlets, Symbol } from "./EventText";

export function Sidebar({ feed }: { feed: TrackerEvent[] | undefined }) {
  const { categories, goTo } = useTracker();
  return (
    <section aria-label="Latest events" className="sidebar">
      <header>
        <h2>Latest events</h2>
        <CategoryFilter />
        <div className="links">
          <LearnLink id="reading-events">How far to trust these</LearnLink>
          <button className="learn-link" onClick={() => goTo({ section: "world", worldView: "sources" })}>
            Who reports them
          </button>
        </div>
      </header>
      {categories.length === 0 ? (
        <p className="muted">No categories selected.</p>
      ) : !feed ? (
        <Loading label="Loading events" rows={6} />
      ) : (
        <ul className="items">
          {feed.map((e) => (
            <li key={e.id} data-mood={moodOf(e.category)}>
              <Symbol category={e.category} />
              <MoodLabel category={e.category} />
              <span>{eventText(e)}</span>
              <Involved countries={e.involved} />
              <small>
                <time dateTime={e.added_at}>{localTime(e.added_at)}</time>, <EventSource event={e} />, <Outlets count={e.outlets} />{" "}
                <AddToAnalysis event={e} />
              </small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
