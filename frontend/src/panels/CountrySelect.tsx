import type { CountryRef } from "../api";

type Props = {
  label: string;
  value: string;
  countries: CountryRef[];
  /** Countries that cannot be chosen, such as the other half of a pair. */
  without?: string[];
  /** Set when choosing nothing is allowed; this names that choice. */
  none?: string;
  onChange: (iso3: string) => void;
};

/** The browser's own list: typing a name jumps to it, and phones show their native picker. */
export function CountrySelect({ label, value, countries, without = [], none, onChange }: Props) {
  const choices = countries
    .filter((c) => !without.includes(c.iso3))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {(none || value === "") && <option value="">{none ?? "Choose a country"}</option>}
        {choices.map((c) => (
          <option key={c.iso3} value={c.iso3}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}
