import { type ReactNode, useState } from "react";
import type { CountryScore } from "../api";
import { colorFor } from "../colors";
import { Flag } from "../flags";
import { LearnLink } from "../learn/LearnLink";
import { useTracker } from "../state";
import { byContinent, type Continent } from "./continents";
import { WINDOW_LABEL } from "./labels";
import { Loading } from "./Loading";

const TOP = 10;

type Props = { countries: CountryScore[] | undefined; children?: ReactNode };

/** `children` sit between the explanation and the list. */
export function CountryList({ countries, children }: Props) {
  const { window } = useTracker();
  const groups = byContinent(countries ?? []);
  return (
    <main className="countries">
      <header>
        <h2>Most conflict news, last {WINDOW_LABEL[window]}</h2>
        <p className="muted">
          The number is how many reported events were about conflict, from accusations to fighting. Tension is their
          share of the country's coverage, from 0 to 100. Not a risk rating.{" "}
          <LearnLink id="tension-score">What does tension mean?</LearnLink>
        </p>
      </header>
      {children}
      {!countries && <Loading label="Loading countries" rows={10} />}
      {countries && groups.length === 0 && <p className="muted">No news stored for this period yet.</p>}
      <div className="continents">
        {groups.map((g) => (
          <ContinentList key={g.continent} group={g} />
        ))}
      </div>
    </main>
  );
}

function ContinentList({ group }: { group: Continent }) {
  const { selected, select } = useTracker();
  const [all, setAll] = useState(false);
  const { continent, conflicts, countries } = group;
  return (
    <section aria-label={continent}>
      <h3>
        {continent} <span className="number">{conflicts.toLocaleString()}</span>
      </h3>
      <ol>
        {(all ? countries : countries.slice(0, TOP)).map((c) => (
          <li key={c.iso3}>
            <button aria-current={c.iso3 === selected} onClick={() => select(c.iso3)}>
              <Flag iso2={c.iso2} />
              <span className="name">{c.name}</span>
              <span className="number">{c.conflicts.toLocaleString()}</span>
              <span className="tension">
                <i style={{ background: colorFor(c.score) }} />
                {c.score === null ? "Not enough data" : `Tension ${c.score.toFixed(0)}`}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {countries.length > TOP && (
        <button className="more" onClick={() => setAll(!all)}>
          {all ? `Show top ${TOP}` : `Show all ${countries.length}`}
        </button>
      )}
    </section>
  );
}
