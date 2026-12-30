/** What the whole screen is looking at. A module-level store, so no provider is needed. */
import { useSyncExternalStore } from "react";
import type { Category, Window } from "./api";
import { CATEGORIES } from "./categories";

export type Section = "monitor" | "world" | "history" | "learn";
export type WorldView = "overview" | "pair" | "compare";

/** Every screen, in the order the top bar shows them. */
export const SECTIONS: { key: Section; label: string }[] = [
  { key: "monitor", label: "Today" },
  { key: "world", label: "World" },
  { key: "history", label: "History maps" },
  { key: "learn", label: "Learn" },
];

type State = {
  section: Section;
  window: Window;
  categories: Category[];
  selected: string | null;
  /** The lesson being read; null shows the list. */
  lesson: string | null;
  worldView: WorldView;
  /** The two countries of the relationship view. */
  pair: [string, string];
  /** One to four countries, side by side. */
  compared: string[];
};

const ALL = CATEGORIES.map((c) => c.key);
const INITIAL: State = {
  section: "monitor",
  window: "24h",
  categories: ALL,
  selected: null,
  lesson: null,
  worldView: "overview",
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
  setSection: (section: Section) => update({ section, lesson: null }),
  openLesson: (lesson: string) => update({ section: "learn", lesson }),
  setWorldView: (worldView: WorldView) => update({ worldView }),
  openPair: (a: string, b: string) => update({ section: "world", worldView: "pair", pair: [a, b] }),
  openCompare: (compared: string[]) => update({ section: "world", worldView: "compare", compared }),
  /** From any section: show this country among today's news. */
  openCountry: (selected: string) => update({ section: "monitor", selected }),
  select: (selected: string | null) => update({ selected }),
};

export const resetTracker = () => update(INITIAL);

export function useTracker() {
  return { ...useSyncExternalStore(subscribe, () => state), ...actions };
}
