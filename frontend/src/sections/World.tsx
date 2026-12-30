import type { CountryScore } from "../api";
import { Chokepoints } from "../panels/Chokepoints";
import { Compare } from "../panels/Compare";
import { ForecastTable } from "../panels/ForecastTable";
import { Rankings } from "../panels/Rankings";
import { Relationship } from "../panels/Relationship";
import { RiskBarometer } from "../panels/RiskBarometer";
import { Sources } from "../panels/Sources";
import { useChokepoints, useForecasts } from "../queries";
import { useTracker, type WorldView } from "../state";

const VIEWS: { key: WorldView; label: string }[] = [
  { key: "overview", label: "Risk" },
  { key: "rankings", label: "Rankings" },
  { key: "straits", label: "Straits" },
  { key: "pair", label: "Two countries" },
  { key: "compare", label: "Compare" },
  { key: "sources", label: "Sources" },
];

/** Beyond one country's news: relationships, comparison and the global picture. */
export function World({ countries }: { countries: CountryScore[] }) {
  const { worldView, setWorldView } = useTracker();
  return (
    <main className="page world">
      <div className="segments" role="group" aria-label="World view">
        {VIEWS.map(({ key, label }) => (
          <button key={key} aria-pressed={worldView === key} onClick={() => setWorldView(key)}>
            {label}
          </button>
        ))}
      </div>
      {worldView === "overview" && <Overview countries={countries} />}
      {worldView === "rankings" && <Rankings />}
      {worldView === "straits" && <Straits />}
      {worldView === "compare" && <Compare countries={countries} />}
      {worldView === "sources" && <Sources />}
      {worldView === "pair" && <Relationship countries={countries} />}
    </main>
  );
}

function Overview({ countries }: { countries: CountryScore[] }) {
  const forecasts = useForecasts();
  return (
    <div className="columns">
      <RiskBarometer countries={countries} />
      <ForecastTable data={forecasts.data} failed={forecasts.isError} />
    </div>
  );
}

function Straits() {
  const { data, isError } = useChokepoints();
  return <Chokepoints data={data} failed={isError} />;
}
