/**
 * Tension levels. The bounds follow how countries really spread out (December 2026): half are
 * under 12, a quarter are over 20, and about one in twenty is over 35.
 * One amber hue, dim to bright on the dark page, so order survives any colour vision.
 */
export const LEVELS = [
  { from: 0, to: 9, label: "Low", color: "#66573d", means: "Mostly good news: talks, visits, agreements, help." },
  { from: 10, to: 19, label: "Moderate", color: "#8f6518", means: "The usual mix. Most countries are here or below." },
  { from: 20, to: 34, label: "High", color: "#dd9527", means: "Much more bad news than most countries." },
  { from: 35, to: 100, label: "Very high", color: "#ffd27a", means: "Bad news dominates. Only about 1 in 20 countries." },
];

/** Give it the rounded score, so the level always matches the number on screen. */
export const levelOf = (score: number) => LEVELS.findLast((l) => score >= l.from) ?? LEVELS[0];

/** Below this a level is light enough to need dark text on it. */
export const needsDarkText = (score: number) => score >= 20;

/** Blue gray, off the ramp: "not enough data" must never read as "calm". */
export const NO_DATA = "#44566a";

export const colorFor = (score: number | null): string => (score === null ? NO_DATA : levelOf(score).color);
