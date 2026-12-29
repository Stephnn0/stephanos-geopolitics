import type { CountryScore, Window } from "../api";

const MIN_EVENTS = 30;
const HOURS = { "24h": 24, "3d": 72, "7d": 168 };
const SLACK_HOURS = 1; // same as COVERAGE_SLACK in the backend

export type Move = CountryScore & { change: number };

export const biggestMoves = (countries: CountryScore[]): Move[] =>
  countries
    .filter((c): c is Move => !!c.change && c.events >= MIN_EVENTS)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, 10);

/** Hours of history missing before this window can be compared with the one before it. */
export function hoursNeeded(window: Window, coverageHours: number): number {
  const missing = 2 * HOURS[window] - coverageHours;
  return missing <= SLACK_HOURS ? 0 : Math.ceil(missing);
}
