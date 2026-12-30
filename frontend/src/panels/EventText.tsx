import type { EventCore, Summary, TrackerEvent } from "../api";
import { CATEGORY, moodOf } from "../categories";
import { titleCase } from "../format";
import { domainOf } from "../links";
import { useTracker } from "../state";
import { Logo } from "./Logo";
import { SourceLink } from "./SourceLink";

export const eventText = (e: EventCore) =>
  `${titleCase(e.actor1)} → ${titleCase(e.actor2)}: ${CATEGORY[e.category].label}, ${e.place}`;

/** What the story is about, in its website's own words; its headline if that is all there is. */
export const Story = ({ summary }: { summary: Summary | undefined }) => {
  const text = summary?.text ?? summary?.title;
  return text ? <p className="gist">{text}</p> : null;
};

export const EventSource = ({ event }: { event: EventCore }) => (
  <SourceLink url={event.url}>
    <Logo domain={domainOf(event.url)} name={domainOf(event.url)} /> {domainOf(event.url)}
  </SourceLink>
);

export function Symbol({ category }: { category: TrackerEvent["category"] }) {
  const { color, shape } = CATEGORY[category];
  return (
    <svg className="symbol" viewBox="0 0 20 20" aria-hidden="true">
      <path d={shape} fill={color} />
    </svg>
  );
}

/** The colour of an event, in words. */
export const MoodLabel = ({ category }: { category: TrackerEvent["category"] }) => (
  <strong className="mood">{moodOf(category) === "good" ? "Good news" : "Bad news"}</strong>
);

/** How many websites carry the story. Repeats of one agency report count too, so this is not proof. */
export const Outlets = ({ count }: { count: number }) => (
  <span className="outlets">{count === 1 ? "1 outlet so far" : `${count} outlets`}</span>
);

/** Takes the event to the notebook as evidence. */
export function AddToAnalysis({ event }: { event: EventCore }) {
  const { draftEvidence } = useTracker();
  const text = eventText(event);
  return (
    <button className="learn-link" aria-label={`Add to analysis: ${text}`} onClick={() => draftEvidence({ text, url: event.url })}>
      Add to analysis
    </button>
  );
}
