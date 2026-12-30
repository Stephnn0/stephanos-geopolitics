import { type KeyboardEvent, useState } from "react";
import type { CountryScore } from "../api";
import { Flag } from "../flags";
import { SearchIcon } from "../icons";
import { useTracker } from "../state";

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function matches(countries: CountryScore[], query: string): CountryScore[] {
  const q = plain(query.trim());
  if (!q) return [];
  const starts = (c: CountryScore) => (plain(c.name).startsWith(q) ? 0 : 1);
  return countries
    .filter((c) => plain(c.name).includes(q) || c.iso3.toLowerCase() === q)
    .sort((a, b) => starts(a) - starts(b) || a.name.localeCompare(b.name))
    .slice(0, 8);
}

type Props = { countries: CountryScore[]; onPick?: (iso3: string) => void };

/** Opens the country in today's news, unless told to do something else with it. */
export function CountrySearch({ countries, onPick }: Props) {
  const { select } = useTracker();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const found = matches(countries, query);

  const type = (text: string) => {
    setQuery(text);
    setActive(0);
  };
  const go = (iso3: string) => {
    (onPick ?? select)(iso3);
    type("");
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") setActive(Math.min(active + 1, found.length - 1));
    else if (e.key === "ArrowUp") setActive(Math.max(active - 1, 0));
    else if (e.key === "Enter" && found[active]) go(found[active].iso3);
    else if (e.key === "Escape" && query) type("");
    else return;
    e.preventDefault(); // Esc here clears the search, not the selected country
  };

  return (
    <div className="search">
      <SearchIcon />
      <input
        role="combobox"
        aria-label="Find a country"
        aria-expanded={found.length > 0}
        aria-controls="search-results"
        aria-activedescendant={found[active] && `search-${found[active].iso3}`}
        placeholder="Find a country"
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(e) => type(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => type("")}
      />
      {query.trim() && (
        <ul id="search-results" role="listbox" aria-label="Matching countries">
          {found.length === 0 && <li className="muted">No country matches.</li>}
          {found.map((c, i) => (
            <li
              key={c.iso3}
              id={`search-${c.iso3}`}
              role="option"
              aria-selected={i === active}
              // mousedown, not click: the input's blur would remove the list first
              onMouseDown={(e) => {
                e.preventDefault();
                go(c.iso3);
              }}
            >
              <Flag iso2={c.iso2} /> {c.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
