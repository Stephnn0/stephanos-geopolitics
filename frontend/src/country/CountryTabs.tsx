import { Fragment, type KeyboardEvent, useEffect, useRef } from "react";
import { useTracker } from "../state";
import { NEWS_TABS, TABS } from "./tabs";

/** Two rows where there is room, one row to swipe on a phone. Arrow keys move between the tabs. */
export function CountryTabs() {
  const { tab, setTab } = useTracker();
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = bar.current!;
    const open = row.querySelector<HTMLElement>('[aria-selected="true"]')!;
    row.scrollLeft = open.offsetLeft - (row.clientWidth - open.offsetWidth) / 2;
  }, [tab]);

  const onKeyDown = (e: KeyboardEvent) => {
    const at = TABS.findIndex((t) => t.key === tab);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const { key } = TABS[(to + TABS.length) % TABS.length];
    setTab(key);
    bar.current!.querySelector<HTMLElement>(`#tab-${key}`)!.focus({ preventScroll: true });
  };
  return (
    <div ref={bar} className="country-tabs" role="tablist" aria-label="About this country" onKeyDown={onKeyDown}>
      {TABS.map(({ key, label }, i) => (
        <Fragment key={key}>
          {i === NEWS_TABS.length && <span className="new-row" role="presentation" />}
          <button
            id={`tab-${key}`} role="tab" aria-selected={tab === key} aria-controls="country-tab"
            tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}
          >
            {label}
          </button>
        </Fragment>
      ))}
    </div>
  );
}
