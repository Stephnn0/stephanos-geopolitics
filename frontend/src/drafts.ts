/** Edits to analyses, kept outside the screen so that leaving it cannot lose one that is not saved. */
import { useSyncExternalStore } from "react";
import { type Analysis, Outdated, saveAnalysis } from "./api";

export type Problem = "outdated" | "failed" | null;
type Draft = { analysis: Analysis; waiting: number; problem: Problem; queue: Promise<void> };

const drafts = new Map<number, Draft>();
const listeners = new Set<() => void>();
let tick = 0;

function changed() {
  tick += 1;
  listeners.forEach((l) => l());
}

const unsaved = (d: Draft | undefined): boolean => d !== undefined && (d.waiting > 0 || d.problem !== null);

/** What to show for an analysis: the person's own edits, unless another tab has since saved more. */
function current(saved: Analysis): Analysis {
  const draft = drafts.get(saved.id);
  return draft && (unsaved(draft) || draft.analysis.version >= saved.version) ? draft.analysis : saved;
}

/** Shows an edit at once and saves edits one after another, each on top of the version before it. */
export function editAnalysis(saved: Analysis, change: Partial<Analysis>, onSaved: (a: Analysis) => void) {
  const { id } = saved;
  const before = drafts.get(id);
  const analysis = { ...current(saved), ...change };
  const save = async () => {
    const now = drafts.get(id);
    if (!now) return; // discarded meanwhile
    try {
      const result = await saveAnalysis({ ...analysis, version: now.analysis.version });
      const after = drafts.get(id);
      if (!after) return;
      onSaved(result);
      drafts.set(id, { ...after, analysis: { ...after.analysis, version: result.version }, waiting: after.waiting - 1, problem: null });
    } catch (error) {
      const after = drafts.get(id);
      if (!after) return;
      drafts.set(id, { ...after, waiting: after.waiting - 1, problem: error instanceof Outdated ? "outdated" : "failed" });
    }
    changed();
  };
  const queue = (before?.queue ?? Promise.resolve()).then(save);
  drafts.set(id, { analysis, waiting: (before?.waiting ?? 0) + 1, problem: before?.problem ?? null, queue });
  changed();
}

export function discardDraft(id: number) {
  if (drafts.delete(id)) changed();
}

export function discardAllDrafts() {
  drafts.clear();
  changed();
}

export function useDrafts() {
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => tick,
  );
  return {
    current,
    problem: (id: number): Problem => drafts.get(id)?.problem ?? null,
    isUnsaved: (id: number) => unsaved(drafts.get(id)),
  };
}

// Closing the tab is the one way left to lose an edit, so the browser asks first.
globalThis.addEventListener?.("beforeunload", (e) => {
  if ([...drafts.values()].some(unsaved)) e.preventDefault();
});
