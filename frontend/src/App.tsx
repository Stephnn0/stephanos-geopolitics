import { useEffect } from "react";
import { WorldMap } from "./map/WorldMap";
import { TopBar } from "./panels/TopBar";
import { useCountries, useLiveUpdates, useShapes, useStatus } from "./queries";
import { useTracker } from "./state";

export function App() {
  const { select } = useTracker();
  const status = useStatus();
  const countries = useCountries();
  const shapes = useShapes();
  useLiveUpdates();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) select(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="app">
      <TopBar status={status.data} />
      <WorldMap shapes={shapes.data} countries={countries.data} />
    </div>
  );
}
