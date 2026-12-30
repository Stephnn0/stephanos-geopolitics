import type { CountryScore } from "../api";
import { Flag } from "../flags";
import { useTracker } from "../state";
import { Loading } from "./Loading";

const TOP = 20;

const good = (c: CountryScore) => c.events - c.conflicts;
const LISTS = {
  good: { mood: "good", count: good, unit: "good" },
  bad: { mood: "bad", count: (c: CountryScore) => c.conflicts, unit: "bad" },
  most: { mood: undefined, count: (c: CountryScore) => c.events, unit: "events" },
};

/** The countries with the most good news, the most bad news, or the most of both. */
export function TopList({ by, countries }: { by: keyof typeof LISTS; countries: CountryScore[] | undefined }) {
  const { select } = useTracker();
  const { mood, count, unit } = LISTS[by];
  if (!countries) return <Loading label="Loading countries" rows={10} />;
  const top = countries.filter((c) => count(c) > 0).sort((a, b) => count(b) - count(a)).slice(0, TOP);
  if (top.length === 0) return <p className="muted">No such news in this period.</p>;
  return (
    <ol className="tops" data-mood={mood}>
      {top.map((c) => (
        <li key={c.iso3}>
          <button onClick={() => select(c.iso3)}>
            <Flag iso2={c.iso2} />
            <span className="name">{c.name}</span>
            <span className="count">
              <strong>{count(c).toLocaleString()}</strong> {unit}
            </span>
            <span className="share" aria-hidden="true">
              {mood !== "good" && <i data-mood="bad" style={{ width: `${(100 * c.conflicts) / count(top[0])}%` }} />}
              {mood !== "bad" && <i data-mood="good" style={{ width: `${(100 * good(c)) / count(top[0])}%` }} />}
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}
