import { useState } from "react";

const KEY = "lessons-read";

function stored(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

/** Which lessons are marked as read, kept in this browser only. */
export function useRead(): { read: string[]; toggle: (id: string) => void } {
  const [read, setRead] = useState(stored);
  const toggle = (id: string) => {
    const next = read.includes(id) ? read.filter((r) => r !== id) : [...read, id];
    setRead(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Storage can be full or blocked. The mark then lasts until the page closes.
    }
  };
  return { read, toggle };
}
