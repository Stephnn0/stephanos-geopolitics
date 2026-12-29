/** What the whole screen is looking at. A module-level store, so no provider is needed. */
import { useSyncExternalStore } from "react";
import type { Category, Window } from "./api";
import { CATEGORIES } from "./categories";

type State = {
  window: Window;
  categories: Category[];
  selected: string | null;
  /** The latest request to move the map. A new object each time, so repeats fly again. */
  flight: { iso3: string } | null;
};

const ALL = CATEGORIES.map((c) => c.key);
const INITIAL: State = { window: "24h", categories: ALL, selected: null, flight: null };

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
  select: (selected: string | null) => update({ selected }),
  flyTo: (iso3: string) => update({ selected: iso3, flight: { iso3 } }),
};

export const resetTracker = () => update(INITIAL);

export function useTracker() {
  return { ...useSyncExternalStore(subscribe, () => state), ...actions };
}
