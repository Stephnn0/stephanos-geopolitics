import { useEffect } from "react";
import { WorldMap } from "./map/WorldMap";
import { CountryPanel } from "./panels/CountryPanel";
import { notice } from "./panels/notice";
import { Sidebar } from "./panels/Sidebar";
import { TopBar } from "./panels/TopBar";
import { useCountries, useEvents, useFeed, useLiveUpdates, useShapes, useStatus } from "./queries";
import { useTracker } from "./state";

export function App() {
  const { select, selected } = useTracker();
  const status = useStatus();
  const countries = useCountries();
  const events = useEvents();
  const feed = useFeed();
  const shapes = useShapes();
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
    <div className={selected ? "app with-country" : "app"}>
      <div className="top">
        <TopBar status={status.data} />
        {message && (
          <p className="notice" role="status">
            {message}
          </p>
        )}
      </div>
      <Sidebar countries={countries.data} feed={feed.data} coverageHours={status.data?.coverage_hours} />
      <WorldMap shapes={shapes.data} countries={countries.data} events={events.data} />
      {selected && <CountryPanel iso3={selected} name={name ?? selected} />}
    </div>
  );
}
