/** What the whole screen is looking at. A module-level store, so no provider is needed. */
import { useSyncExternalStore } from "react";
import type { Category, Window } from "./api";
import { CATEGORIES } from "./categories";
import type { Level } from "./learn/lessons";

export type Section = "globe" | "learn" | "world" | "history" | "notebook";
export type NotebookView = "forecasts" | "analyses" | "watchlist";
export type WorldView = "overview" | "rankings" | "straits" | "pair" | "compare" | "sources";
/** What the path shows: things to read, things to use, or both. */
export type Kind = "all" | "lesson" | "tool";
/** What opens over the globe, one at a time. */
export type Panel = "good" | "bad" | "most" | "countries" | "latest" | "guide";
/** Where a step of the path leads. */
export type Place = { section: Section; panel?: Panel; worldView?: WorldView; notebookView?: NotebookView; selected?: string; page?: string; metric?: string };

/** Every screen, in the order the bottom bar shows them. */
export const SECTIONS: { key: Section; label: string }[] = [
  { key: "globe", label: "Globe" },
  { key: "world", label: "World" },
  { key: "history", label: "Maps" },
  { key: "learn", label: "Learning" },
  { key: "notebook", label: "Notebook" },
];

type State = {
  section: Section;
  window: Window;
  categories: Category[];
  selected: string | null;
  /** The list open over the globe; null shows only the globe. */
  panel: Panel | null;
  /** Which part of the path to show. */
  level: Level | "all";
  kind: Kind;
  /** The lesson being read; null shows the path. */
  lesson: string | null;
  /** The country whose full page is open over the globe. */
  page: string | null;
  worldView: WorldView;
  /** The figure countries are ranked by. */
  metric: string;
  /** The two countries of the relationship view. */
  pair: [string, string];
  /** One to four countries, side by side. */
  compared: string[];
  notebookView: NotebookView;
  /** An event on its way into an analysis. */
  draft: { text: string; url: string } | null;
};

const ALL = CATEGORIES.map((c) => c.key);
const INITIAL: State = {
  section: "globe",
  window: "24h",
  categories: ALL,
  selected: null,
  panel: null,
  level: "all",
  kind: "all",
  lesson: null,
  page: null,
  worldView: "overview",
  metric: "gdp",
  pair: ["USA", "CHN"],
  compared: ["USA", "CHN"],
  notebookView: "forecasts",
  draft: null,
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
  setSection: (section: Section) => update({ section, lesson: null, page: null, panel: null, selected: null }),
  setLevel: (level: State["level"]) => update({ level }),
  setKind: (kind: Kind) => update({ kind }),
  setMetric: (metric: string) => update({ metric }),
  /** From anywhere: the full page of a country. */
  openPage: (page: string) => update({ section: "globe", page, panel: null, selected: null }),
  closePage: () => update({ page: null }),
  setPanel: (panel: Panel | null) => update({ panel }),
  /** Opens one screen of the app, with nothing left over from before. */
  goTo: (place: Place) => update({ lesson: null, selected: null, page: null, panel: null, ...place }),
  openLesson: (lesson: string) => update({ section: "learn", lesson }),
  setWorldView: (worldView: WorldView) => update({ worldView }),
  openPair: (a: string, b: string) => update({ section: "world", worldView: "pair", pair: [a, b] }),
  openCompare: (compared: string[]) => update({ section: "world", worldView: "compare", compared }),
  setNotebookView: (notebookView: NotebookView) => update({ notebookView }),
  draftEvidence: (draft: NonNullable<State["draft"]>) => update({ section: "notebook", notebookView: "analyses", draft }),
  clearDraft: () => update({ draft: null }),
  /** From any section: show the news about this country. */
  openCountry: (selected: string) => update({ section: "globe", page: null, selected }),
  select: (selected: string | null) => update({ selected }),
};

export const resetTracker = () => update(INITIAL);

export function useTracker() {
  return { ...useSyncExternalStore(subscribe, () => state), ...actions };
}
