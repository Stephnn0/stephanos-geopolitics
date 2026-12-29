import type { Category } from "./api";

/** Colour and shape both identify a category: no six colours stay distinct for every reader. */
export const CATEGORIES: { key: Category; label: string; color: string; shape: string }[] = [
  // `shape` is an SVG path in a 20 by 20 box, used for the map symbols and the filter buttons.
  { key: "violence", label: "Violence", color: "#eb6263", shape: "M4 1 10 7 16 1 19 4 13 10 19 16 16 19 10 13 4 19 1 16 7 10 1 4Z" },
  { key: "military", label: "Military posture", color: "#9887ef", shape: "M3 3H17V17H3Z" },
  { key: "sanctions", label: "Sanctions & pressure", color: "#00a888", shape: "M1 4H19L10 19Z" },
  { key: "protest", label: "Protest", color: "#0aac23", shape: "M10 1 19 16H1Z" },
  { key: "tension", label: "Political tension", color: "#dfe8ee", shape: "M10 0 20 10 10 20 0 10Z" },
  { key: "cooperation", label: "Diplomacy", color: "#338ced", shape: "M10 2A8 8 0 1 1 10 18A8 8 0 1 1 10 2Z" },
];

export const CATEGORY = Object.fromEntries(CATEGORIES.map((c) => [c.key, c])) as Record<
  Category,
  (typeof CATEGORIES)[number]
>;
