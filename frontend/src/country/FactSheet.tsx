import { type ReactNode, useState } from "react";
import type { CountryRef } from "../api";
import { Flag } from "../flags";
import { useTracker } from "../state";
import { neighbours, short } from "./facts";
import { Bars } from "./figures/Bars";
import { electricity, shares } from "./figures/shares";

const SHORT = 46; // letters that fit in a tile
type Row = [string, string];

/** Stored facts, shown by their shape: percentages as bars, short ones as tiles, and long ones folded away. */
export function Facts({ rows, countries }: { rows: Row[]; countries: CountryRef[] }) {
  const power = electricity(rows);
  const bars: ReactNode[] = power.parts.length > 0 ? [<Bars key="electricity" title="Electricity comes from" parts={power.parts} />] : [];
  const tiles: Row[] = [];
  const long: Row[] = [];
  let around: string | null = null;
  for (const [label, text] of power.rest) {
    const list = shares(text);
    if (label === "Neighbours") around = text;
    else if (list) bars.push(<Bars key={label} title={label} parts={list.parts} year={list.year} />);
    else (text.length <= SHORT && !text.includes("\n") ? tiles : long).push([label, text]);
  }
  return (
    <>
      {around && <Neighbours text={around} countries={countries} />}
      {tiles.length > 0 && (
        <dl className="fact-tiles">
          {tiles.map(([label, text]) => {
            const [, value, year] = text.match(/^(.*?)\s*\((\d{4})(?: est\.)?\)$/) ?? [null, text, null];
            return <div key={label}><dt>{label}</dt><dd>{value} {year && <small>{year}</small>}</dd></div>;
          })}
        </dl>
      )}
      {bars.length > 0 && <div className="share-grid">{bars}</div>}
      {long.length > 0 && (
        <details className="more-facts">
          <summary>More about this</summary>
          <dl className="fact-list">
            {long.map(([label, text]) => <div key={label}><dt>{label}</dt><dd><LongText text={text} /></dd></div>)}
          </dl>
        </details>
      )}
    </>
  );
}

function Neighbours({ text, countries }: { text: string; countries: CountryRef[] }) {
  const { visit } = useTracker();
  return (
    <section aria-label="Neighbours">
      <h4>Neighbours, by length of border</h4>
      <ul className="neighbours">
        {neighbours(text, countries).map(({ country, text: km }) => (
          <li key={country?.iso3 ?? km}>
            {country ? <button onClick={() => visit(country.iso3)}><Flag iso2={country.iso2} /> {country.name} <small>{km}</small></button> : <small>{km}</small>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LongText({ text, most = 260 }: { text: string; most?: number }) {
  const [all, setAll] = useState(false);
  const start = short(text, most);
  return (
    <>
      {(all || !start ? text : start).split("\n").map((line, i) => <p key={i}>{line}</p>)}
      {start && <button className="text-link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show less" : "Show all"}</button>}
    </>
  );
}
