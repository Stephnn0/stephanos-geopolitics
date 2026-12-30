import type { TrackerEvent } from "../api";
import { CATEGORY } from "../categories";
import { titleCase } from "../format";
import { domainOf } from "../links";
import { SourceLink } from "./SourceLink";

export const eventText = (e: TrackerEvent) =>
  `${titleCase(e.actor1)} → ${titleCase(e.actor2)}: ${CATEGORY[e.category].label}, ${e.place}`;

export const EventSource = ({ event }: { event: TrackerEvent }) => (
  <SourceLink url={event.url}>{domainOf(event.url)}</SourceLink>
);

export function Symbol({ category }: { category: TrackerEvent["category"] }) {
  const { color, shape } = CATEGORY[category];
  return (
    <svg className="symbol" viewBox="0 0 20 20" aria-hidden="true">
      <path d={shape} fill={color} />
    </svg>
  );
}

/** How many websites carry the story. Repeats of one agency report count too, so this is not proof. */
export const Outlets = ({ count }: { count: number }) => (
  <span className="outlets">{count === 1 ? "1 outlet, not confirmed by others yet" : `${count} outlets`}</span>
);
