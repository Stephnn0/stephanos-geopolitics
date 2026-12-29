import type { CountryScore } from "../api";

export type Continent = { continent: string; conflicts: number; countries: CountryScore[] };

/** Countries with any news, grouped by continent. Most conflict events first at both levels. */
export function byContinent(countries: CountryScore[]): Continent[] {
  const groups = Map.groupBy(
    countries.filter((c) => c.events > 0),
    (c) => c.continent,
  );
  return [...groups]
    .map(([continent, members]) => ({
      continent,
      conflicts: members.reduce((sum, c) => sum + c.conflicts, 0),
      countries: members.sort(
        (a, b) => b.conflicts - a.conflicts || b.events - a.events || a.name.localeCompare(b.name),
      ),
    }))
    .sort((a, b) => b.conflicts - a.conflicts || a.continent.localeCompare(b.continent));
}
