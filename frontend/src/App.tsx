import { type ReactNode, useEffect, useState } from "react";
import { BookIcon, ClockIcon, GlobeIcon, MapIcon, NoteIcon } from "./icons";
import { notice } from "./panels/notice";
import { PeriodBar } from "./panels/PeriodBar";
import { TopBar } from "./panels/TopBar";
import { useCountries, useLiveUpdates, useSignposts, useStatus } from "./queries";
import { History } from "./sections/History";
import { Learn } from "./sections/Learn";
import { Monitor } from "./sections/Monitor";
import { Notebook } from "./sections/Notebook";
import { World } from "./sections/World";
import { SECTIONS, type Section, useTracker } from "./state";
import { useOverlay } from "./useOverlay";

const ICONS: Record<Section, () => ReactNode> = {
  monitor: ClockIcon,
  world: GlobeIcon,
  notebook: NoteIcon,
  history: MapIcon,
  learn: BookIcon,
};

/** On a phone only one of these fits at a time; wider screens show both. */
const VIEWS = [
  { key: "countries", label: "Countries" },
  { key: "latest", label: "Latest events" },
] as const;

export function App() {
  const { section, setSection, select, selected } = useTracker();
  const [view, setView] = useState<"countries" | "latest">("countries");
  const today = section === "monitor";
  const open = today && selected !== null;
  const covered = useOverlay() && open;
  const status = useStatus();
  const countries = useCountries();
  const signposts = useSignposts();
  useLiveUpdates();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) select(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const message = today && notice(status.data, status.isError);
  return (
    <div className={open ? "app with-country" : "app"} data-view={view} data-section={section}>
      <div className="top" inert={covered}>
        <TopBar
          status={status.data}
          countries={countries.data}
          met={signposts.data?.filter((s) => s.new).length}
        />
        {today && (
          <div className="views segments" role="group" aria-label="Show">
            {VIEWS.map(({ key, label }) => (
              <button key={key} aria-pressed={view === key} onClick={() => setView(key)}>
                {label}
              </button>
            ))}
          </div>
        )}
        {today && <PeriodBar />}
        {message && (
          <p className="notice" role="status">
            {message}
          </p>
        )}
      </div>
      {today && <Monitor countries={countries.data} covered={covered} />}
      {section === "world" && <World countries={countries.data ?? []} />}
      {section === "notebook" && <Notebook countries={countries.data ?? []} />}
      {section === "history" && <History />}
      {section === "learn" && <Learn />}
      <nav className="tabs" aria-label="Sections, bottom" inert={covered}>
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
