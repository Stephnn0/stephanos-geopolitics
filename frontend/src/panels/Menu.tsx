import { type KeyboardEvent, type ReactNode, useEffect, useRef } from "react";
import { CloseIcon, GlobeIcon, MapIcon, NewsIcon, PairIcon, ScalesIcon } from "../icons";
import { type Place, useTracker } from "../state";
import { useReturnFocus } from "./useReturnFocus";

type Item = { label: string; about: string; icon: () => ReactNode; place: Place };

/** Everywhere the app can go. All but the history maps open over the globe. */
const ITEMS: Item[] = [
  { label: "Globe", about: "Every country, its news and rankings", icon: GlobeIcon, place: { section: "globe" } },
  { label: "Compare", about: "Up to four countries side by side", icon: ScalesIcon, place: { section: "globe", panel: "compare" } },
  { label: "Two countries", about: "How they get along", icon: PairIcon, place: { section: "globe", panel: "pair" } },
  { label: "Sources", about: "Websites, reporters and data", icon: NewsIcon, place: { section: "globe", panel: "sources" } },
  { label: "History maps", about: "Borders from 3000 BC to 2019", icon: MapIcon, place: { section: "history" } },
];

/** Slides in from the left. The page behind it must be inert while it is open. */
export function Menu({ onClose }: { onClose: () => void }) {
  const { section, panel, goTo } = useTracker();
  const box = useRef<HTMLDivElement>(null);
  useReturnFocus();
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.preventDefault(); // Esc closes the menu, not what is open behind it
    onClose();
  };
  return (
    <div className="menu-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className="drawer" role="dialog" aria-modal="true" aria-label="Menu" tabIndex={-1} onKeyDown={onKeyDown}>
        <header>
          <button className="modal-close" aria-label="Close menu" onClick={onClose}><CloseIcon /></button>
          <strong>Geo Tracker</strong>
        </header>
        <nav aria-label="Screens">
          <ul>
            {ITEMS.map(({ label, about, icon: ItemIcon, place }) => (
              <li key={label}>
                <button
                  aria-current={section === place.section && panel === (place.panel ?? null) ? "page" : undefined}
                  onClick={() => { onClose(); goTo(place); }}
                >
                  <ItemIcon />
                  <span>{label} <small>{about}</small></span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
