import { BLOCKS, type BlockKey } from "../blocks";

export type CountryTab = "overview" | "news" | "events" | "people" | BlockKey;
type Part = { key: CountryTab; label: string };
export type Category = { key: string; label: string; parts: Part[] };

const block = (key: BlockKey): Part => ({ key, label: BLOCKS.find((b) => b.key === key)!.label });

/** A country's page: five tabs, each with two or three parts. */
export const CATEGORIES: Category[] = [
  { key: "now", label: "Now", parts: [{ key: "overview", label: "Overview" }, { key: "news", label: "Latest news" }, { key: "events", label: "Since 2020" }] },
  { key: "people", label: "People & power", parts: [{ key: "people", label: "People" }, block("power")] },
  { key: "land", label: "Land & resources", parts: [block("geography"), block("resources")] },
  { key: "economy", label: "Economy & technology", parts: [block("economics"), block("technology")] },
  { key: "world", label: "Security & world", parts: [block("security"), block("relations"), block("history")] },
];

export const categoryOf = (tab: CountryTab): Category => CATEGORIES.find((c) => c.parts.some((p) => p.key === tab))!;
