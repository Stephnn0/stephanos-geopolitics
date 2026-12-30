import type { UseQueryResult } from "@tanstack/react-query";
import type { CountryScore, Traits } from "../api";
import { Flag } from "../flags";
import { CloseIcon } from "../icons";
import { useTracker } from "../state";
import { anyPicked, countIn, type Filter, FILTERS, matching, summary, type World } from "./filters";

type Props = { countries: CountryScore[]; traits: UseQueryResult<Traits>; onPick: (iso3: string) => void; onClose: () => void };

/** The filters side by side, one open at a time. The open one colors the globe, so its groups are also the legend. */
export function FilterPanel({ countries, traits: { data, isError, refetch }, onPick, onClose }: Props) {
  const { picked, clearPicked, colorBy, setColorBy } = useTracker();
  const world: World = { countries, traits: data?.countries ?? {} };
  const chosen = anyPicked(picked);
  const found = chosen ? matching(world, picked).toSorted((a, b) => a.name.localeCompare(b.name)) : [];
  return (
    <section
      className="filters" aria-label="Filters"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        onClose();
      }}
    >
      <header>
        <h3>Filters</h3>
        <span className="muted" role="status">{chosen && data ? `${found.length} ${found.length === 1 ? "match" : "matches"}` : ""}</span>
        {chosen && <button className="text-link" onClick={clearPicked}>Clear</button>}
        <button className="filters-close" aria-label="Close filters" onClick={onClose}><CloseIcon /></button>
      </header>
      <div className="filters-body">
        {isError && (
          <p role="alert">
            The filters could not be loaded. <button className="secondary" onClick={() => void refetch()}>Try again</button>
          </p>
        )}
        {data && (
          <>
            <div className="filter-names" role="group" aria-label="Color the globe by">
              {FILTERS.map(({ key, label }) => (
                <button key={key} aria-pressed={colorBy === key} onClick={() => setColorBy(key)}>
                  {label} {!!picked[key]?.length && <strong>{picked[key].length}</strong>}
                </button>
              ))}
            </div>
            <Groups filter={FILTERS.find((f) => f.key === colorBy)!} world={world} />
          </>
        )}
        {chosen && data && (
          <div className="matches">
            <p className="muted">{FILTERS.filter((f) => picked[f.key]?.length).map((f) => summary(f, picked)).join(" + ")}</p>
            <ul aria-label="Matching countries">
              {found.map((c) => (
                <li key={c.iso3}><button onClick={() => onPick(c.iso3)}><Flag iso2={c.iso2} /> {c.name}</button></li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

function Groups({ filter, world }: { filter: Filter; world: World }) {
  const { picked, togglePicked } = useTracker();
  const counts = countIn(world, picked, filter);
  const chosen = filter.groups.filter((g) => picked[filter.key]?.includes(g.key));
  return (
    <ul className="filter-groups" aria-label={filter.label}>
      {filter.groups.map((g) => (
        <li key={g.key}>
          <button aria-pressed={chosen.includes(g)} onClick={() => togglePicked(filter.key, g.key)}>
            <i style={{ background: g.color }} />
            <span>{g.label}</span>{" "}
            <small className="number">{counts.get(g.key) ?? 0}</small>
          </button>
          {chosen.length === 1 && chosen[0] === g && <p className="muted">{g.about}</p>}
        </li>
      ))}
    </ul>
  );
}
