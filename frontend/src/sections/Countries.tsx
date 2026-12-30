import { useState } from "react";
import type { CountryScore } from "../api";
import { CountryPage } from "../country/CountryPage";
import { Flag } from "../flags";
import { SearchIcon } from "../icons";
import { Loading } from "../panels/Loading";
import { useTracker } from "../state";

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

/** Every country, and a full page for each. */
export function Countries({ countries }: { countries: CountryScore[] }) {
  const { page } = useTracker();
  return page ? <CountryPage key={page} iso3={page} countries={countries} /> : <Index countries={countries} />;
}

function Index({ countries }: { countries: CountryScore[] }) {
  const { openPage } = useTracker();
  const [query, setQuery] = useState("");
  const found = countries.filter((c) => plain(c.name).includes(plain(query.trim())));
  const continents = [...Map.groupBy(found, (c) => c.continent)].sort(([a], [b]) => a.localeCompare(b));
  return (
    <main className="page index">
      <header>
        <h2>Countries</h2>
        <p className="muted">
          Open one to see its government, its top politicians, how it was founded, and all eight building blocks.
        </p>
      </header>
      <div className="search">
        <SearchIcon />
        <input
          type="search"
          aria-label="Find a country"
          placeholder="Find a country"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {countries.length === 0 && <Loading label="Loading countries" rows={8} />}
      {countries.length > 0 && found.length === 0 && <p className="muted">No country matches.</p>}
      {continents.map(([continent, members]) => (
        <section key={continent} aria-label={continent}>
          <h3>
            {continent} <small>{members.length}</small>
          </h3>
          <ul>
            {members.sort(byName).map((c) => (
              <li key={c.iso3}>
                <button onClick={() => openPage(c.iso3)}>
                  <Flag iso2={c.iso2} /> <span>{c.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
