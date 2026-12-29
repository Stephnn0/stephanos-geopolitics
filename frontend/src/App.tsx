import { useEffect, useState } from "react";
import { ClockIcon, ListIcon, MapIcon } from "./icons";
import { notice } from "./panels/notice";
import { PeriodBar } from "./panels/PeriodBar";
import { TopBar } from "./panels/TopBar";
import { useCountries, useLiveUpdates, useStatus } from "./queries";
import { History } from "./sections/History";
import { Monitor } from "./sections/Monitor";
import { useTracker } from "./state";
import { useOverlay } from "./useOverlay";

/** On a phone only one of these fits at a time; wider screens show the first two together. */
const TABS = [
  { key: "countries", label: "Countries", Icon: ListIcon },
  { key: "latest", label: "Latest events", Icon: ClockIcon },
  { key: "history", label: "History maps", Icon: MapIcon },
] as const;

export function App() {
  const { section, setSection, select, selected } = useTracker();
  const [view, setView] = useState<"countries" | "latest">("countries");
  const today = section === "monitor";
  const open = today && selected !== null;
  const covered = useOverlay() && open;
  const status = useStatus();
  const countries = useCountries();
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
        <TopBar status={status.data} countries={countries.data} />
        {today && <PeriodBar />}
        {message && (
          <p className="notice" role="status">
            {message}
          </p>
        )}
      </div>
      {today ? <Monitor countries={countries.data} covered={covered} /> : <History />}
      <nav className="tabs" aria-label="View" inert={covered}>
        {TABS.map(({ key, label, Icon }) => (
          <button
            key={key}
            aria-current={(today ? view : "history") === key ? "page" : undefined}
            onClick={() => {
              setSection(key === "history" ? "history" : "monitor");
              if (key !== "history") setView(key);
            }}
          >
            <Icon />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
