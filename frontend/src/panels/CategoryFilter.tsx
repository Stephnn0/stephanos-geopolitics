import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { CATEGORIES } from "../categories";
import { ChevronIcon } from "../icons";
import { useTracker } from "../state";
import { Symbol } from "./EventText";

/** Which kinds of event to list. Never affects counts or scores. */
export function CategoryFilter() {
  const { categories, toggleCategory, allCategories } = useTracker();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !open) return;
    e.preventDefault(); // Esc here closes the menu, not the selected country
    setOpen(false);
    trigger.current?.focus();
  };

  const all = categories.length === CATEGORIES.length;
  return (
    <div className="filter" ref={root} onKeyDown={onKeyDown}>
      <button ref={trigger} className="filter-trigger" aria-expanded={open} aria-controls="categories" onClick={() => setOpen(!open)}>
        {all ? "All categories" : `${categories.length} of ${CATEGORIES.length} categories`}
        <ChevronIcon />
      </button>
      {open && (
        <div id="categories" className="menu" role="group" aria-label="Event categories">
          {CATEGORIES.map((c) => (
            <label key={c.key}>
              <input type="checkbox" checked={categories.includes(c.key)} onChange={() => toggleCategory(c.key)} />
              <Symbol category={c.key} />
              {c.label}
            </label>
          ))}
          {!all && <button onClick={allCategories}>Select all</button>}
        </div>
      )}
    </div>
  );
}
