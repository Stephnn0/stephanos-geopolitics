import { useState } from "react";
import type { CountryScore } from "../api";
import { useTracker } from "../state";
import { byContinent, type Continent } from "./continents";
import { CountryRow } from "./CountryRow";
import { Loading } from "./Loading";

const TOP = 10;

/** Every country by continent, the most bad news first. */
export function CountryList({ countries }: { countries: CountryScore[] | undefined }) {
  const { setPanel } = useTracker();
  const groups = byContinent(countries ?? []);
  return (
    <>
      {!countries && <Loading label="Loading countries" rows={10} />}
      {countries && !countries.some((c) => c.events > 0) && <p className="muted">No news stored for this period yet.</p>}
      <button className="learn-link" onClick={() => setPanel("guide")}>
        What do the numbers mean?
      </button>
      <div className="continents">
        {groups.map((g) => (
          <ContinentList key={g.continent} group={g} />
        ))}
      </div>
    </>
  );
}

function ContinentList({ group }: { group: Continent }) {
  const [all, setAll] = useState(false);
  const { continent, conflicts, countries } = group;
  return (
    <section aria-label={continent}>
      <h3>
        {continent} <span className="number">{conflicts.toLocaleString()} bad</span>
      </h3>
      <ol>
        {(all ? countries : countries.slice(0, TOP)).map((c) => (
          <li key={c.iso3}>
            <CountryRow country={c} />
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
