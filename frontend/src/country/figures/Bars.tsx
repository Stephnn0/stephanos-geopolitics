import type { CountryRef } from "../../api";
import { Flag } from "../../flags";
import { useTracker } from "../../state";
import { countryNamed } from "../facts";
import type { Share } from "./shares";

const TOP = 8;

/** Parts of a whole, largest as they come. */
export function Bars({ title, parts, year }: { title: string; parts: Share[]; year?: string | null }) {
  return (
    <section className="shares" aria-label={title}>
      <h4>{title} {year && <small>{year}</small>}</h4>
      <ul className="bars">
        {parts.slice(0, TOP).map((p) => (
          <li key={p.name}>
            <span>{p.name}</span>
            <b className="number">{p.percent}%</b>
            <i style={{ width: `${Math.min(100, p.percent)}%` }} />
          </li>
        ))}
      </ul>
    </section>
  );
}

type TradeProps = { iso3: string; title: string; parts: Share[]; year: string | null; what?: string; countries: CountryRef[]; most: number };

/** Where goods go or come from. A country opens how the two get along. */
export function Trade({ iso3, title, parts, year, what, countries, most }: TradeProps) {
  const { openPair } = useTracker();
  return (
    <section className="shares" aria-label={title}>
      <h4>{title} {year && <small>{year}</small>}</h4>
      <ul className="bars">
        {parts.map((p) => {
          const country = countryNamed(p.name, countries);
          const row = (
            <>
              <span>{country && <Flag iso2={country.iso2} />} {country?.name ?? p.name}</span>
              <b className="number">{p.percent}%</b>
              <i style={{ width: `${(100 * p.percent) / most}%` }} />
            </>
          );
          return <li key={p.name}>{country && country.iso3 !== iso3 ? <button onClick={() => openPair(iso3, country.iso3)}>{row}</button> : row}</li>;
        })}
      </ul>
      {what && <p className="goods">{what.replace(/\s*\(\d{4}[^)]*\)$/, "")}</p>}
    </section>
  );
}
