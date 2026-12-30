import { useState } from "react";
import type { Chokepoint, Chokepoints as Reply } from "../api";
import { LearnLink } from "../learn/LearnLink";
import { useTracker } from "../state";
import { EventList } from "./EventList";
import { WINDOW_LABEL } from "./labels";
import { Loading } from "./Loading";
import { SourceLink } from "./SourceLink";
import { Stale } from "./Stale";

const TOP = 6;

/** Narrow sea passages much of world trade depends on, and the conflict news around them. */
export function Chokepoints({ data, failed }: { data: Reply | undefined; failed: boolean }) {
  const { window } = useTracker();
  const [all, setAll] = useState(false);
  const points = data?.chokepoints ?? [];
  return (
    <section aria-label="Straits and canals">
      <h2>Straits and canals</h2>
      <p className="muted">
        Conflict reports within 300 km in the last {WINDOW_LABEL[window]}. Typical traffic, not live.{" "}
        <LearnLink id="energy-chokepoints">Why these matter</LearnLink>
      </p>
      {!data ? (
        failed ? <p className="muted">Straits and canals are unavailable right now.</p> : <Loading label="Loading straits" rows={6} />
      ) : (
        <>
          <ul className="points">
            {(all ? points : points.slice(0, TOP)).map((p) => (
              <Point key={p.id} point={p} />
            ))}
          </ul>
          {points.length > TOP && (
            <button className="more" onClick={() => setAll(!all)}>
              {all ? `Show top ${TOP}` : `Show all ${points.length}`}
            </button>
          )}
          <Stale age={data} source="PortWatch" />
          <p className="muted note">
            Traffic: UN Global Platform; <SourceLink url="https://portwatch.imf.org/">IMF PortWatch</SourceLink>. A report
            nearby is not always about ships.
          </p>
        </>
      )}
    </section>
  );
}

function Point({ point }: { point: Chokepoint }) {
  const { name, ships_per_day: ships, tankers_per_day: tankers, nearby_conflicts: reports, events } = point;
  const count = reports.toLocaleString();
  return (
    <li>
      <h3>{name}</h3>
      <p>{reports === 0 ? "No conflict reports nearby" : `${count} conflict ${reports === 1 ? "report" : "reports"} nearby`}</p>
      {ships !== null && (
        <p className="muted">
          {`${ships.toFixed(0)} ships a day${tankers === null ? "" : `, ${tankers.toFixed(0)} of them tankers`}`}
        </p>
      )}
      {events.length > 0 && <EventList events={events} />}
    </li>
  );
}
