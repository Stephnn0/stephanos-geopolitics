import { type KeyboardEvent, useEffect, useRef } from "react";
import { useTracker } from "../state";
import { CATEGORIES, categoryOf } from "./tabs";

/** Five categories as tabs, and under them the parts of the open one. Arrow keys move between the tabs. */
export function CountryTabs() {
  const { tab, setTab } = useTracker();
  const open = categoryOf(tab);
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = bar.current!;
    const at = row.querySelector<HTMLElement>('[aria-selected="true"]')!;
    row.scrollLeft = at.offsetLeft - (row.clientWidth - at.offsetWidth) / 2;
  }, [open]);

  const onKeyDown = (e: KeyboardEvent) => {
    const at = CATEGORIES.indexOf(open);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: CATEGORIES.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const { key, parts } = CATEGORIES[(to + CATEGORIES.length) % CATEGORIES.length];
    setTab(parts[0].key);
    bar.current!.querySelector<HTMLElement>(`#tab-${key}`)!.focus({ preventScroll: true });
  };
  return (
    <>
      <div ref={bar} className="country-tabs" role="tablist" aria-label="About this country" onKeyDown={onKeyDown}>
        {CATEGORIES.map((c) => (
          <button
            key={c.key} id={`tab-${c.key}`} role="tab" aria-selected={c === open} aria-controls="country-tab"
            tabIndex={c === open ? 0 : -1} onClick={() => c !== open && setTab(c.parts[0].key)}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div className="country-parts" role="group" aria-label={open.label}>
        {open.parts.map(({ key, label }) => (
          <button key={key} aria-pressed={key === tab} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
    </>
  );
}
