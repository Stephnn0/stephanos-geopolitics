import type { TrackerEvent } from "../api";
import { Involved } from "../flags";
import { localDateTime } from "../format";
import { AddToAnalysis, EventSource, eventText, Outlets, Symbol } from "./EventText";

/** Events with their date, for lists that reach back more than a day. */
export function EventList({ events }: { events: TrackerEvent[] }) {
  return (
    <ul className="items">
      {events.map((e) => (
        <li key={e.id}>
          <Symbol category={e.category} />
          <span>{eventText(e)}</span>
          <Involved countries={e.involved} />
          <small>
            <time dateTime={e.added_at}>{localDateTime(e.added_at)}</time>, <EventSource event={e} />,{" "}
            <Outlets count={e.outlets} /> <AddToAnalysis event={e} />
          </small>
        </li>
      ))}
    </ul>
  );
}
