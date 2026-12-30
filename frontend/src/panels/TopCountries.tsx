import type { CountryScore } from "../api";
import { Flag } from "../flags";
import { useTracker } from "../state";

const TOP = 5;

const good = (c: CountryScore) => c.events - c.conflicts;
const LISTS = [
  { title: "Most good news", mood: "good", count: good, unit: "good" },
  { title: "Most bad news", mood: "bad", count: (c: CountryScore) => c.conflicts, unit: "bad" },
  { title: "Most news overall", mood: undefined, count: (c: CountryScore) => c.events, unit: "events" },
];

/** The five countries with the most good news, the most bad news, and the most of both. */
export function TopCountries({ countries }: { countries: CountryScore[] }) {
  const { select } = useTracker();
  return (
    <div className="tops">
      {LISTS.map(({ title, mood, count, unit }) => {
        const top = countries.filter((c) => count(c) > 0).sort((a, b) => count(b) - count(a)).slice(0, TOP);
        if (top.length === 0) return null;
        return (
          <section key={title} aria-label={title} data-mood={mood}>
            <h2>{title}</h2>
            <ol>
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
          </section>
        );
      })}
    </div>
  );
}
