/** What the resource map can show, and how. Counts and sizes come from the points themselves. */
import type { ResourceKind, Resources } from "../../api";
import type { Point, Style } from "../map/draw";

export type { Mark, Point } from "../map/draw";
export type Kind = Style & { key: ResourceKind; many: string };

export const KINDS: Kind[] = [
  { key: "minerals", many: "Mineral deposits", one: "Mineral deposit", color: "#f0c435", mark: "diamond" },
  { key: "fields", many: "Oil and gas fields", one: "Oil or gas field", color: "#d98a5b", mark: "triangle" },
  { key: "hydro", many: "Hydro plants", one: "Hydro plant", color: "#4a9ff5", mark: "circle" },
  { key: "nuclear", many: "Nuclear plants", one: "Nuclear plant", color: "#d56bf0", mark: "circle" },
  { key: "wind", many: "Wind farms", one: "Wind farm", color: "#7fe0d4", mark: "circle" },
  { key: "solar", many: "Solar farms", one: "Solar farm", color: "#ff9f2e", mark: "circle" },
  { key: "geothermal", many: "Geothermal plants", one: "Geothermal plant", color: "#ff6f61", mark: "circle" },
  { key: "biomass", many: "Biomass and waste plants", one: "Biomass or waste plant", color: "#8fc34a", mark: "circle" },
  { key: "coal", many: "Coal plants", one: "Coal plant", color: "#a9b4c0", mark: "circle" },
  { key: "gas", many: "Gas plants", one: "Gas plant", color: "#9a8cf5", mark: "circle" },
  { key: "oil", many: "Oil plants", one: "Oil plant", color: "#b5765a", mark: "circle" },
  { key: "data", many: "Data centers", one: "Data center", color: "#ffffff", mark: "square" },
];

const FEW = 400; // so many points can all be shown at once and still be told apart
const FIRST: ResourceKind[] = ["minerals", "hydro", "nuclear", "data"];

export const kindsIn = (all: Resources): Kind[] => KINDS.filter((k) => all[k.key]?.length);

/** What is shown before the person chooses: everything, or the main kinds of a country that has too much. */
export function firstShown(all: Resources): ResourceKind[] {
  const present = kindsIn(all).map((k) => k.key);
  const total = present.reduce((n, k) => n + all[k]!.length, 0);
  const main = present.filter((k) => FIRST.includes(k));
  return total <= FEW || main.length === 0 ? present : main;
}

/** "102 GW", from megawatts. */
export function power(megawatts: number): string {
  const [value, unit] = megawatts >= 1000 ? [megawatts / 1000, "GW"] : [megawatts, "MW"];
  return `${value.toLocaleString("en", { maximumFractionDigits: value < 10 ? 1 : 0 })} ${unit}`;
}

/** All plants of a kind together; null for what makes no electricity. */
export function capacity(points: Point[]): number | null {
  const sizes = points.map((p) => p[3]).filter((x) => typeof x === "number");
  return sizes.length ? sizes.reduce((a, b) => a + b, 0) : null;
}

/** What a point is, in words. */
export function describe(kind: Style, [, , name, extra]: Point): { name: string; text: string } {
  const more = typeof extra === "number" ? power(extra) : extra;
  return { name: name || `Unnamed ${kind.one.toLowerCase()}`, text: more ? `${kind.one}, ${more}` : kind.one };
}

const SHORT: Record<string, string> = { ree: "rare earth elements", pge: "platinum group", "platinum group elements": "platinum group" };

/** How many deposits hold each mineral, most first. A deposit with two counts for both. */
export function minerals(points: Point[] = []): [string, number][] {
  const counts = new Map<string, number>();
  for (const [, , , extra] of points) {
    for (const m of new Set(String(extra ?? "").toLowerCase().replace(/\s*\([^)]*\)/g, "").split(/[,;-]/).map((s) => SHORT[s.trim()] ?? s.trim()))) if (m) counts.set(m, (counts.get(m) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
