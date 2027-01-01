/** Colors countries by where they stand on one figure. */
import type { Ranking } from "../api";

/** Lowest to highest. It gets lighter as well as changing hue, so it also reads without color. */
export const RAMP = ["#4a4a94", "#3a6ea5", "#2f8fa3", "#2fab8c", "#69c469", "#a9cc45", "#efd546"];

export type Row = Ranking["countries"][number];

/** By place, not by value: otherwise one giant would leave everyone else the same color. */
export const colorAt = (rank: number, of: number) => RAMP[Math.min(RAMP.length - 1, Math.floor(((of - rank) / Math.max(1, of - 1)) * RAMP.length))];

/** The ranked countries that the filters leave; null leaves all. Their places stay those in the world. */
export const within = (rows: Row[], among: Set<string> | null) => (among ? rows.filter((r) => among.has(r.iso3)) : rows);

export const rankFills = (rows: Row[], of: number) => new Map(rows.map((r) => [r.iso3, colorAt(r.rank, of)]));

/** How long a bar is, 0 to 1. Scores around zero are measured from the lowest one. */
export function shareOf(value: number, all: Row[]): number {
  const values = all.map((r) => r.value);
  const low = Math.min(0, ...values);
  return (value - low) / (Math.max(...values) - low || 1);
}
