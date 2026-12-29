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
