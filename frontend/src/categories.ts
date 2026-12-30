import type { Category } from "./api";

export type Mood = "good" | "bad";
export const BLUE = "#5aa5f5";
export const RED = "#f0686c";

/** Countries working together is good news; everything else is one against another. Same split as GDELT's. */
export const moodOf = (category: Category): Mood => (category === "cooperation" ? "good" : "bad");

/** Colour says good or bad news; shape says which kind. */
export const CATEGORIES: { key: Category; label: string; color: string; shape: string }[] = [
  // `shape` is an SVG path in a 20 by 20 box, used beside events and on the filter buttons.
  { key: "violence", label: "Violence", color: RED, shape: "M4 1 10 7 16 1 19 4 13 10 19 16 16 19 10 13 4 19 1 16 7 10 1 4Z" },
  { key: "military", label: "Military posture", color: RED, shape: "M3 3H17V17H3Z" },
  { key: "sanctions", label: "Sanctions & pressure", color: RED, shape: "M1 4H19L10 19Z" },
  { key: "protest", label: "Protest", color: RED, shape: "M10 1 19 16H1Z" },
  { key: "tension", label: "Political tension", color: RED, shape: "M10 0 20 10 10 20 0 10Z" },
  { key: "cooperation", label: "Diplomacy", color: BLUE, shape: "M10 2A8 8 0 1 1 10 18A8 8 0 1 1 10 2Z" },
];

export const CATEGORY = Object.fromEntries(CATEGORIES.map((c) => [c.key, c])) as Record<
  Category,
  (typeof CATEGORIES)[number]
>;
