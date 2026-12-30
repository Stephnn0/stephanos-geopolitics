import { BLOCKS, type BlockKey } from "../blocks";

export type CountryTab = "overview" | "news" | "events" | "people" | "sources" | BlockKey;

/** The tabs of a country: first what is happening there, then the building blocks. */
export const NEWS_TABS: { key: CountryTab; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "news", label: "Latest news" },
  { key: "events", label: "Main events" },
  { key: "people", label: "People" },
  { key: "sources", label: "Sources" },
];
export const TABS = [...NEWS_TABS, ...BLOCKS.map(({ key, label }) => ({ key: key as CountryTab, label }))];
