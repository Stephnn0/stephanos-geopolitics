/** Tension bands: one amber hue, dark to bright, so order survives any colour vision. */
export const BANDS = [
  { from: 0, label: "0 to 15", color: "#55452b" },
  { from: 15, label: "15 to 30", color: "#7e6131" },
  { from: 30, label: "30 to 45", color: "#a97e33" },
  { from: 45, label: "45 to 60", color: "#d99f36" },
  { from: 60, label: "60 and over", color: "#ffca56" },
];

/** From here up a band is light enough to need dark text on it. */
export const needsDarkText = (score: number) => score >= 30;

/** Cool gray, off the ramp: "not enough data" must never read as "calm". */
export const NO_DATA = "#34424f";

export function colorFor(score: number | null): string {
  if (score === null) return NO_DATA;
  return (BANDS.findLast((b) => score >= b.from) ?? BANDS[0]).color;
}
