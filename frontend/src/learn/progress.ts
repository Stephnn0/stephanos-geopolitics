import { useSyncExternalStore } from "react";

const KEY = "lessons-read"; // holds tools too; the name is from when there were only lessons
const listeners = new Set<() => void>();
let unsaved: string | null = null; // used only when the browser refuses to store anything

function raw(): string {
  try {
    return unsaved ?? localStorage.getItem(KEY) ?? "[]";
  } catch {
    return unsaved ?? "[]";
  }
}

function parse(text: string): string[] {
  try {
    const value = JSON.parse(text);
    return Array.isArray(value) ? value.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function save(ids: string[]) {
  const text = JSON.stringify(ids);
  try {
    localStorage.setItem(KEY, text);
    unsaved = null;
  } catch {
    unsaved = text; // storage is full or blocked: the marks last until the page closes
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Which steps of the path are done, kept in this browser only. */
export function useRead() {
  const read = parse(useSyncExternalStore(subscribe, raw));
  return {
    read,
    mark: (id: string) => save([...new Set([...parse(raw()), id])]),
    toggle: (id: string) => {
      const now = parse(raw());
      save(now.includes(id) ? now.filter((r) => r !== id) : [...now, id]);
    },
  };
}
