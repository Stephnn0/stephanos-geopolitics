import type { Unusual } from "../api";
import { Flag } from "../flags";
import { LearnLink } from "../learn/LearnLink";
import { useTracker } from "../state";

/** Countries far above their own normal level, which a plain count hides behind the big ones. */
export function UnusualToday({ data }: { data: Unusual | undefined }) {
  const { select } = useTracker();
  if (!data) return null;
  return (
    <section className="unusual" aria-label="Unusual today">
      <h3>
        Unusual today <LearnLink id="indicators">How this works</LearnLink>
      </h3>
      {!data.ready ? (
        <p className="muted">
          Learning what is normal: {data.days} of {data.needed} days. A day counts when the app has nearly all of it.
        </p>
      ) : data.countries.length === 0 ? (
        <p className="muted">Nothing unusual today.</p>
      ) : (
        <>
          <p className="muted">Far more conflict news in the last 24 hours than on that country's normal day.</p>
          <ul>
            {data.countries.map((c) => (
              <li key={c.iso3}>
                <button onClick={() => select(c.iso3)}>
                  <Flag iso2={c.iso2} />
                  <span className="name">{c.name}</span>
                  <strong>{c.times === null ? "Usually none" : `${c.times}× normal`}</strong>
                  <small>
                    {c.conflicts.toLocaleString()} conflict events, usually {c.normal.toLocaleString()}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
