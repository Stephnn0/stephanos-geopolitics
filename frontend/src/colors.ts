/** Tension bands: one amber hue, light to dark, so order survives any colour vision. */
export const BANDS = [
  { from: 0, label: "0 to 15", color: "#f6e3b8" },
  { from: 15, label: "15 to 30", color: "#eec06a" },
  { from: 30, label: "30 to 45", color: "#d9942a" },
  { from: 45, label: "45 to 60", color: "#b0620f" },
  { from: 60, label: "60 and over", color: "#7f3509" },
];

/** Below this a band is light enough to need dark text on it. */
export const needsDarkText = (score: number) => score < 45;

/** Cool gray, off the ramp: "not enough data" must never read as "calm". */
export const NO_DATA = "#c9d4da";

export function colorFor(score: number | null): string {
  if (score === null) return NO_DATA;
  return (BANDS.findLast((b) => score >= b.from) ?? BANDS[0]).color;
}
