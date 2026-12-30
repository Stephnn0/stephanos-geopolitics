import { useState } from "react";
import { BLOCKS } from "../blocks";
import { Flag } from "../flags";
import { figure } from "../format";
import { useRanking } from "../queries";
import { useTracker } from "../state";
import { Loading } from "./Loading";
import { SourceLink } from "./SourceLink";
import { Stale } from "./Stale";

const TOP = 20;

/** All countries on one figure at a time. There is no total score: adding these up would mean nothing. */
export function Rankings() {
  const { metric, setMetric, openPage } = useTracker();
  const { data, isPending, isError } = useRanking(metric);
  const [all, setAll] = useState(false);
  if (!data) {
    if (isPending) return <Loading label="Loading the ranking" rows={8} />;
    return <p className="muted">{isError && "The World Bank could not be reached. Try again in a minute."}</p>;
  }
  const { label, unit } = data.metric;
  const rows = all ? data.countries : data.countries.slice(0, TOP);
  const rest = data.countries.length - rows.length;
  return (
    <section aria-label="Rankings">
      <h2>Rankings</h2>
      <p className="muted">Pick a figure and see every country on it. Being high is not always good.</p>
      <div className="fields">
        <label className="field">
          <span>Figure</span>
          <select aria-label="Figure" value={metric} onChange={(e) => setMetric(e.target.value)}>
            {BLOCKS.map((b) => ({ ...b, metrics: data.metrics.filter((m) => m.block === b.key) }))
              .filter((b) => b.metrics.length > 0)
              .map((b) => (
                <optgroup key={b.key} label={b.label}>
                  {b.metrics.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label}
                    </option>
                  ))}
                </optgroup>
              ))}
          </select>
        </label>
      </div>
      {isError && <p className="muted">This figure could not be loaded. Showing the last one that was.</p>}
      <table className="table ranking" aria-label={label}>
        <thead>
          <tr>
            <th scope="col">Country</th>
            <th scope="col">{unit === "index" ? "Score" : unit}</th>
            <th scope="col">Year</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.iso3}>
              <th scope="row">
                <div>
                  <span className="place">{c.rank}</span>
                  <button onClick={() => openPage(c.iso3)}>
                    <Flag iso2={c.iso2} /> {c.name}
                  </button>
                </div>
              </th>
              <td>{figure(c.value, unit)}</td>
              <td>{c.year}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rest > 0 && (
        <button className="more" onClick={() => setAll(true)}>
          Show all {data.countries.length}
        </button>
      )}
      <Stale age={data} source="The World Bank" />
      <p className="muted note">
        {unit === "index" && "Scores run from about \u22122.5 (weak) to +2.5 (strong) and rest on surveys and expert opinion. "}
        Source: <SourceLink url="https://data.worldbank.org/">World Bank</SourceLink>, CC BY 4.0. Countries with no recent
        figure are left out.
      </p>
    </section>
  );
}
