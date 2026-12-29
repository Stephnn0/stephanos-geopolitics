import { useEffect, useState } from "react";
import { ClockIcon, ListIcon } from "./icons";
import { CountryList } from "./panels/CountryList";
import { CountryPanel } from "./panels/CountryPanel";
import { notice } from "./panels/notice";
import { PeriodBar } from "./panels/PeriodBar";
import { Sidebar } from "./panels/Sidebar";
import { TopBar } from "./panels/TopBar";
import { useCountries, useFeed, useLiveUpdates, useStatus } from "./queries";
import { useTracker } from "./state";
import { useOverlay } from "./useOverlay";

/** On a phone only one of these fits at a time; wider screens show both. */
const VIEWS = [
  { key: "countries", label: "Countries", Icon: ListIcon },
  { key: "latest", label: "Latest events", Icon: ClockIcon },
] as const;

export function App() {
  const { select, selected } = useTracker();
  const [view, setView] = useState<(typeof VIEWS)[number]["key"]>("countries");
  const covered = useOverlay() && selected !== null;
  const status = useStatus();
  const countries = useCountries();
  const feed = useFeed();
  useLiveUpdates();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) select(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const message = notice(status.data, status.isError);
  const name = countries.data?.find((c) => c.iso3 === selected)?.name;
  return (
    <div className={selected ? "app with-country" : "app"} data-view={view}>
      <div className="top" inert={covered}>
        <TopBar status={status.data} countries={countries.data} />
        <PeriodBar />
        {message && (
          <p className="notice" role="status">
            {message}
          </p>
        )}
      </div>
      <div className="content" inert={covered}>
        <Sidebar feed={feed.data} />
        <CountryList countries={countries.data} />
      </div>
      {selected && <CountryPanel iso3={selected} name={name ?? selected} />}
      <nav className="tabs" aria-label="View" inert={covered}>
        {VIEWS.map(({ key, label, Icon }) => (
          <button key={key} aria-current={view === key ? "page" : undefined} onClick={() => setView(key)}>
            <Icon />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
