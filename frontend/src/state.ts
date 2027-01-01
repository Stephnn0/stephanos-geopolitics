/** What the whole screen is looking at. A module-level store, so no provider is needed. */
import { useSyncExternalStore } from "react";
import type { Category, Window } from "./api";
import { CATEGORIES } from "./categories";
import type { CountryTab } from "./country/tabs";

export type Section = "globe" | "history";
/** What opens over the globe, one at a time. */
export type Panel = "good" | "bad" | "most" | "countries" | "latest" | "guide" | "signposts" | "compare" | "pair" | "sources";
/** What colors the globe, instead of one color per country. Its panel is open while it does. */
export type Layer = "rankings" | "filters";
/** Where a button that leaves its own screen leads. */
export type Place = { section: Section; panel?: Panel; layer?: Layer; selected?: string; tab?: CountryTab; metric?: string };

type State = {
  section: Section;
  window: Window;
  categories: Category[];
  /** The country open over the globe, or over the list it was picked from. */
  selected: string | null;
  tab: CountryTab;
  /** The list open over the globe; null shows only the globe. */
  panel: Panel | null;
  layer: Layer | null;
  /** The globe's filters: which one colors it, and the groups chosen in each. They also narrow a ranking. */
  colorBy: string;
  picked: Record<string, string[]>;
  /** Whether the news moves on from country to country by itself. */
  touring: boolean;
  /** The figure the globe ranks countries by. */
  metric: string;
  /** The two countries of the relationship view. */
  pair: [string, string];
  /** One to four countries, side by side. */
  compared: string[];
};

const ALL = CATEGORIES.map((c) => c.key);
const INITIAL: State = {
  section: "globe",
  window: "24h",
  categories: ALL,
  selected: null,
  tab: "overview",
  panel: null,
  layer: null,
  colorBy: "system",
  picked: {},
  touring: true,
  metric: "gdp",
  pair: ["USA", "CHN"],
  compared: ["USA", "CHN"],
};

let state = INITIAL;
const listeners = new Set<() => void>();

function update(change: Partial<State>) {
  state = { ...state, ...change };
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const actions = {
  setWindow: (window: Window) => update({ window }),
  toggleCategory: (c: Category) =>
    update({
      categories: ALL.filter((k) => (k === c ? !state.categories.includes(k) : state.categories.includes(k))),
    }),
  allCategories: () => update({ categories: ALL }),
  setSection: (section: Section) => update({ section, panel: null, selected: null }),
  setLayer: (layer: Layer | null) => update({ layer }),
  setColorBy: (colorBy: string) => update({ colorBy }),
  togglePicked: (filter: string, group: string) => {
    const before = state.picked[filter] ?? [];
    update({ picked: { ...state.picked, [filter]: before.includes(group) ? before.filter((g) => g !== group) : [...before, group] } });
  },
  setTouring: (touring: boolean) => update({ touring }),
  clearPicked: () => update({ picked: {} }),
  setMetric: (metric: string) => update({ metric }),
  /** From anywhere: a country, from its first tab. */
  openPage: (selected: string) => update({ section: "globe", selected, tab: "overview", panel: null }),
  setPanel: (panel: Panel | null) => update({ panel }),
  /** Opens one screen of the app, with nothing left over from before. */
  goTo: (place: Place) => update({ selected: null, tab: "overview", panel: null, ...place }),
  openPair: (a: string, b: string) => update({ section: "globe", selected: null, panel: "pair", pair: [a, b] }),
  openCompare: (compared: string[]) => update({ section: "globe", selected: null, panel: "compare", compared }),
  /** From any section: show the news about this country. */
  openCountry: (selected: string) => update({ section: "globe", selected, tab: "news" }),
  /** From a list of news. */
  select: (selected: string | null) => update({ selected, tab: "news" }),
  /** From one country to another, on the same tab. */
  visit: (selected: string) => update({ selected }),
  setTab: (tab: CountryTab) => update({ tab }),
};

export const resetTracker = () => update(INITIAL);

export function useTracker() {
  return { ...useSyncExternalStore(subscribe, () => state), ...actions };
}
