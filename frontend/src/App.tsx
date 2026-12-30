import { type ReactNode, useEffect } from "react";
import { BookIcon, GlobeIcon, MapIcon, NoteIcon, RankIcon } from "./icons";
import { notice } from "./panels/notice";
import { TopBar } from "./panels/TopBar";
import { useCountries, useLiveUpdates, useSignposts, useStatus } from "./queries";
import { History } from "./sections/History";
import { Learn } from "./sections/Learn";
import { Home } from "./sections/Home";
import { Notebook } from "./sections/Notebook";
import { World } from "./sections/World";
import { SECTIONS, type Section, useTracker } from "./state";

const ICONS: Record<Section, () => ReactNode> = {
  globe: GlobeIcon,
  world: RankIcon,
  notebook: NoteIcon,
  history: MapIcon,
  learn: BookIcon,
};

export function App() {
  const { section, setSection, select, selected, panel, setPanel, page, closePage } = useTracker();
  const home = section === "globe";
  const open = home && (selected !== null || panel !== null || page !== null);
  const status = useStatus();
  const countries = useCountries();
  const signposts = useSignposts();
  useLiveUpdates();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      // One layer at a time: the country first, then the list it was picked from.
      if (page) closePage();
      else if (selected) select(null);
      else setPanel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, page]);

  const message = home && notice(status.data, status.isError);
  return (
    <div className="app">
      <div className="top" inert={open}>
        <TopBar met={signposts.data?.filter((s) => s.new).length} />
        {message && (
          <p className="notice" role="status">
            {message}
          </p>
        )}
      </div>
      {section === "globe" && <Home countries={countries.data} status={status.data} />}
      {section === "world" && <World countries={countries.data ?? []} />}
      {section === "notebook" && <Notebook countries={countries.data ?? []} />}
      {section === "history" && <History />}
      {section === "learn" && <Learn />}
      <nav className="tabs" aria-label="Sections" inert={open}>
        {SECTIONS.map(({ key, label }) => {
          const SectionIcon = ICONS[key];
          return (
            <button key={key} aria-current={section === key ? "page" : undefined} onClick={() => setSection(key)}>
              <SectionIcon />
              {label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
