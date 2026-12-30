import type { CountryRef } from "./api";
import { useTracker } from "./state";

/** Drawings from the flag-icons package, built into the app. Each loads only when it is shown. */
const FILES = import.meta.glob<string>("../node_modules/flag-icons/flags/4x3/??.svg", { eager: true, query: "?url", import: "default" });

export const flagUrl = (iso2: string): string | undefined => FILES[`../node_modules/flag-icons/flags/4x3/${iso2.toLowerCase()}.svg`];

/** Always shown beside the country's name, so screen readers can skip it. */
export function Flag({ iso2 }: { iso2: string }) {
  const url = flagUrl(iso2);
  return url ? <img className="flag" src={url} alt="" width={24} height={18} loading="lazy" /> : null;
}

export function Involved({ countries }: { countries: CountryRef[] }) {
  const { openCountry } = useTracker();
  return (
    <span className="involved">
      {countries.map((c) => (
        <button key={c.iso3} onClick={() => openCountry(c.iso3)}>
          <Flag iso2={c.iso2} /> {c.name}
        </button>
      ))}
    </span>
  );
}
