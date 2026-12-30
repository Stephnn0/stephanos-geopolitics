import type { CountryScore } from "../api";
import { levelOf, NO_DATA } from "../colors";
import { Flag } from "../flags";
import { useTracker } from "../state";
import { MoodBar } from "./MoodBar";

/** One country in a list: its good and bad news, and its tension. Opens the country. */
export function CountryRow({ country: c }: { country: CountryScore }) {
  const { selected, select } = useTracker();
  const score = c.score === null ? null : Math.round(c.score);
  return (
    <button aria-current={c.iso3 === selected} onClick={() => select(c.iso3)}>
      <Flag iso2={c.iso2} />
      <span className="name">
        {c.name}
        <MoodBar bad={c.conflicts} events={c.events} />
      </span>
      {score === null ? (
        <span className="tension">
          <i style={{ background: NO_DATA }} />
          <small>Not enough data</small>
        </span>
      ) : (
        <span className="tension">
          <i style={{ background: levelOf(score).color }} />
          <span>Tension {score}</span>
          <small>{levelOf(score).label}</small>
        </span>
      )}
    </button>
  );
}
