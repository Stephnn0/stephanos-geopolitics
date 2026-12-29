import { useEffect } from "react";
import { CountryList } from "./panels/CountryList";
import { CountryPanel } from "./panels/CountryPanel";
import { notice } from "./panels/notice";
import { Sidebar } from "./panels/Sidebar";
import { TopBar } from "./panels/TopBar";
import { useCountries, useFeed, useLiveUpdates, useStatus } from "./queries";
import { useTracker } from "./state";

export function App() {
  const { select, selected } = useTracker();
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
    <div className={selected ? "app with-country" : "app"}>
      <div className="top">
        <TopBar status={status.data} />
        {message && (
          <p className="notice" role="status">
            {message}
          </p>
        )}
      </div>
      <Sidebar countries={countries.data} feed={feed.data} />
      <CountryList countries={countries.data} />
      {selected && <CountryPanel iso3={selected} name={name ?? selected} />}
    </div>
  );
}
