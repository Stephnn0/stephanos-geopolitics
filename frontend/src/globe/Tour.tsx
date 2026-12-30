import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Flag } from "../flags";
import { NextIcon, PauseIcon, PlayIcon } from "../icons";
import { SourceLink } from "../panels/SourceLink";
import { useAround, useSummaries } from "../queries";
import { useTracker } from "../state";

export const SHOW = 9_000; // ms a story stays
export const TURN = 700; // ms between two stories, while one fades and the globe sets off
/** Kept outside the component, so coming back from another section goes on where it was. */
let at: string | null = null;
export const forgetTour = () => { at = null; };

/** Whether the browser tab is in view. */
const useInView = () => useSyncExternalStore(
  (changed) => { document.addEventListener("visibilitychange", changed); return () => document.removeEventListener("visibilitychange", changed); },
  () => !document.hidden,
);

type Props = {
  /** False while something covers the globe. */
  on: boolean;
  /** Only these countries, while a filter is on. */
  among: Map<string, string> | null;
  onShow: (iso3: string) => void;
};

/** News from one country after another: each story appears, vanishes, and the next country follows. */
export function Tour({ on, among, onShow }: Props) {
  const { touring, setTouring, openCountry } = useTracker();
  const inView = useInView();
  const { data } = useAround();
  const [iso3, setIso3] = useState(at);
  const [leaving, setLeaving] = useState(false);
  const [reading, setReading] = useState(false);
  const stories = among ? data?.filter((s) => among.has(s.iso3)) : data;
  const place = Math.max(0, stories?.findIndex((s) => s.iso3 === iso3) ?? 0);
  const story = stories?.[place];
  const next = stories?.[(place + 1) % stories.length];
  const { data: summaries } = useSummaries(story && [story]);
  useSummaries(next && on && touring && inView ? [next] : undefined); // ready before it is shown

  const show = useRef(onShow);
  show.current = onShow;
  useEffect(() => {
    if (!story) return;
    at = story.iso3;
    show.current(story.iso3);
  }, [story?.iso3]);

  const waiting = !on || !inView || !touring || reading;
  useEffect(() => {
    if (!story || waiting || leaving) return;
    const timer = setTimeout(() => setLeaving(true), SHOW);
    return () => clearTimeout(timer);
  }, [story?.iso3, waiting, leaving]);
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => {
      if (next) setIso3(next.iso3);
      setLeaving(false);
    }, TURN);
    return () => clearTimeout(timer);
  }, [leaving]);

  if (!story) return null;
  const text = summaries?.[story.id]?.text;
  return (
    <section
      className="tour" aria-label="News around the world" data-leaving={leaving}
      onPointerEnter={(e) => setReading(e.pointerType !== "touch")} onPointerLeave={() => setReading(false)}
    >
      <header>
        <button className="tour-country" onClick={() => openCountry(story.iso3)}><Flag iso2={story.iso2} /> <span>{story.name}</span></button>
        <button aria-label={touring ? "Pause the news" : "Play the news"} onClick={() => setTouring(!touring)}>{touring ? <PauseIcon /> : <PlayIcon />}</button>
        <button aria-label="Next country" onClick={() => setLeaving(true)}><NextIcon /></button>
      </header>
      <div
        className="tour-story" key={story.iso3}
        onFocus={(e) => setReading(e.target.matches(":focus-visible"))} onBlur={() => setReading(false)}
      >
        <strong><SourceLink url={story.url}>{story.title}</SourceLink></strong>
        {text && <p className="gist">{text}</p>}
      </div>
    </section>
  );
}
