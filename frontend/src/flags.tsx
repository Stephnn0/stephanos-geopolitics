import type { CountryRef } from "./api";
import { useTracker } from "./state";

/** "FR" -> the French flag. Drawn by the system's emoji font, so nothing is downloaded. */
export const flagEmoji = (iso2: string) =>
  String.fromCodePoint(...[...iso2].map((c) => c.charCodeAt(0) - 65 + 0x1f1e6));

/** Always shown beside the country's name, so screen readers can skip it. */
export const Flag = ({ iso2 }: { iso2: string }) => (
  <span className="flag" aria-hidden="true">
    {flagEmoji(iso2)}
  </span>
);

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
