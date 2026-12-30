import type { CountryScore } from "../api";
import { colorFor } from "../colors";
import { Flag } from "../flags";
import { useTracker } from "../state";

/** One country in a list: conflict events and tension. Opens the country. */
export function CountryRow({ country: c }: { country: CountryScore }) {
  const { selected, select } = useTracker();
  return (
    <button aria-current={c.iso3 === selected} onClick={() => select(c.iso3)}>
      <Flag iso2={c.iso2} />
      <span className="name">{c.name}</span>
      <span className="number">{c.conflicts.toLocaleString()}</span>
      <span className="tension">
        <i style={{ background: colorFor(c.score) }} />
        {c.score === null ? "Not enough data" : `Tension ${c.score.toFixed(0)}`}
      </span>
    </button>
  );
}
