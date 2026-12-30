import { CATEGORIES } from "../categories";
import { ChevronIcon } from "../icons";
import { useTracker } from "../state";
import { Symbol } from "./EventText";
import { useMenu } from "./useMenu";

/** Which kinds of event to list. Never affects counts or scores. */
export function CategoryFilter() {
  const { categories, toggleCategory, allCategories } = useTracker();
  const { open, setOpen, root, trigger, onKeyDown } = useMenu();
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
