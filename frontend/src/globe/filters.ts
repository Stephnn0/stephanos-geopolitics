/** What the globe can be colored and narrowed by.
 *
 * To add a filter, add one entry to FILTERS. If it needs something new about each country,
 * add that under the same key to TRAITS in backend/app/factbook.py. The panel, the counts,
 * the colors and combining it with the others then work by themselves.
 */
import type { CountryScore, Government, Traits } from "../api";
import { KINDS } from "../country/power/model";

export type Group = { key: string; label: string; about: string; color: string };
export type Filter = {
  key: string;
  label: string;
  groups: Group[];
  /** The key of a country's group. */
  of: (country: CountryScore, traits: Record<string, string>) => string | undefined;
};
/** Chosen groups by filter. Groups of one filter add up; different filters narrow each other. */
export type Picked = Record<string, string[]>;
export type World = { countries: CountryScore[]; traits: Traits["countries"] };

const SYSTEM_COLORS: Record<Government["kind"], string> = {
  presidential: "#4a90f5", semi: "#25bccb", assembly: "#9481f2", parliamentary: "#3db26b",
  crown: "#f0c435", realm: "#f08a35", ruler: "#a65a33", party: "#e2433f",
  clergy: "#ec72b8", council: "#bfe04f", interim: "#d3dbe5", territory: "#74879e",
};

export const FILTERS: Filter[] = [
  {
    key: "system",
    label: "Political system",
    groups: (Object.keys(SYSTEM_COLORS) as Government["kind"][]).map((key) => ({ key, label: KINDS[key][0], about: KINDS[key][1], color: SYSTEM_COLORS[key] })),
    of: (_, traits) => traits.system,
  },
  {
    key: "structure",
    label: "Federal or unitary",
    groups: [
      { key: "federal", label: "Federal", about: "States or provinces have powers of their own, which the national government cannot simply take away.", color: "#f0a63a" },
      { key: "unitary", label: "Unitary", about: "The national government holds the power, and decides how much its regions may do.", color: "#4a90f5" },
    ],
    of: (_, traits) => traits.structure,
  },
];

const keyOf = ({ traits }: World, filter: Filter, country: CountryScore) => filter.of(country, traits[country.iso3] ?? {});

export const anyPicked = (picked: Picked) => Object.values(picked).some((keys) => keys.length > 0);

/** The countries that pass every filter, leaving out `except`. */
export function matching(world: World, picked: Picked, except?: Filter): CountryScore[] {
  const active = FILTERS.filter((f) => f !== except && picked[f.key]?.length);
  return world.countries.filter((c) => active.every((f) => picked[f.key].includes(keyOf(world, f, c) ?? "")));
}

/** How many countries each group of a filter has, given what the other filters leave. */
export function countIn(world: World, picked: Picked, filter: Filter): Map<string, number> {
  const counts = new Map<string, number>();
  for (const c of matching(world, picked, filter)) {
    const key = keyOf(world, filter, c);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** A color for each matching country, by its group in `filter`. */
export function fillsBy(world: World, picked: Picked, filter: Filter): Map<string, string> {
  const colors = new Map(filter.groups.map((g) => [g.key, g.color]));
  return new Map(matching(world, picked).flatMap((c) => {
    const color = colors.get(keyOf(world, filter, c) ?? "");
    return color ? [[c.iso3, color] as const] : [];
  }));
}

export function groupOf(world: World, filter: Filter, iso3: string): Group | undefined {
  const country = world.countries.find((c) => c.iso3 === iso3);
  const key = country && keyOf(world, filter, country);
  return filter.groups.find((g) => g.key === key);
}

/** What is chosen in a filter, in words. */
export function summary(filter: Filter, picked: Picked): string {
  const chosen = filter.groups.filter((g) => picked[filter.key]?.includes(g.key));
  return chosen.map((g) => g.label).join(", ");
}
