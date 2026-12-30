import { type ReactNode, useEffect } from "react";
import { ClockIcon, FlagsIcon, GlobeIcon, MapIcon, NoteIcon, BookIcon } from "./icons";
import { notice } from "./panels/notice";
import { PeriodBar } from "./panels/PeriodBar";
import { TopBar } from "./panels/TopBar";
import { useCountries, useLiveUpdates, useSignposts, useStatus } from "./queries";
import { Countries } from "./sections/Countries";
import { History } from "./sections/History";
import { Learn } from "./sections/Learn";
import { Monitor } from "./sections/Monitor";
import { Notebook } from "./sections/Notebook";
import { World } from "./sections/World";
import { SECTIONS, type Section, useTracker } from "./state";

const ICONS: Record<Section, () => ReactNode> = {
  monitor: ClockIcon,
  countries: FlagsIcon,
  world: GlobeIcon,
  notebook: NoteIcon,
  history: MapIcon,
  learn: BookIcon,
};

const VIEWS = [
  { key: "countries", label: "By country" },
  { key: "latest", label: "Latest events" },
  { key: "guide", label: "Explained" },
] as const;

export function App() {
  const { section, setSection, select, selected, todayView, setTodayView } = useTracker();
  const today = section === "monitor";
  const open = today && selected !== null;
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
    <div className="app">
      <div className="top" inert={open}>
        <TopBar
          status={status.data}
          countries={countries.data}
          met={signposts.data?.filter((s) => s.new).length}
        />
        {today && (
          <div className="views segments" role="group" aria-label="Show">
            {VIEWS.map(({ key, label }) => (
              <button key={key} aria-pressed={todayView === key} onClick={() => setTodayView(key)}>
                {label}
              </button>
            ))}
          </div>
        )}
        {today && todayView === "countries" && <PeriodBar />}
        {message && (
          <p className="notice" role="status">
            {message}
          </p>
        )}
      </div>
      {today && <Monitor countries={countries.data} covered={open} />}
      {section === "countries" && <Countries countries={countries.data ?? []} />}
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
