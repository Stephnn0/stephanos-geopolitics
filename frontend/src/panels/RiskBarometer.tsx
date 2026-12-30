import { useState } from "react";
import type { CountryScore, RiskMonth } from "../api";
import { BLUE, RED } from "../categories";
import { LineChart } from "../charts/LineChart";
import { monthLabel } from "../format";
import { useRisk } from "../queries";
import { Loading } from "./Loading";
import { SourceLink } from "./SourceLink";
import { Stale } from "./Stale";

const TEN_YEARS = 120;
const CLOSE = 5; // percent
const RECENT = 60; // months

export function summary(world: RiskMonth[]): string {
  const latest = world[world.length - 1];
  const before = world.slice(-TEN_YEARS - 1, -1);
  const average = before.reduce((sum, m) => sum + m.risk, 0) / before.length;
  const percent = Math.round((100 * (latest.risk - average)) / average);
  const place =
    Math.abs(percent) < CLOSE ? "close to its average" : `${Math.abs(percent)}% ${percent > 0 ? "above" : "below"} its average`;
  return `In ${monthLabel(latest.month)} it stood at ${latest.risk.toFixed(0)}, which is ${place} of the ten years before.`;
}

/** How much newspapers write about geopolitical danger, month by month. */
export function RiskBarometer({ countries }: { countries: CountryScore[] }) {
  const [iso3, setIso3] = useState("");
  const [all, setAll] = useState(false);
  const { data, isPending } = useRisk(iso3);
  const choices = countries
    .filter((c) => data?.available.includes(c.iso3))
    .sort((a, b) => a.name.localeCompare(b.name));
  const name = countries.find((c) => c.iso3 === iso3)?.name ?? "the world";
  const recent = <T,>(months: T[]) => (all ? months : months.slice(-RECENT));
  const world = recent(data?.world ?? []);
  const own = recent(data?.country ?? []);
  return (
    <section aria-label="Global risk">
      <h2>Global risk</h2>
      {!data ? (
        isPending ? <Loading label="Loading the risk index" rows={5} /> : <p className="muted">The risk index is unavailable right now.</p>
      ) : (
        <>
          <p>{summary(data.world)}</p>
          <p className="muted">
            It counts articles about geopolitical danger in ten large English-language newspapers. 100 is the average of
            1985 to 2019. Threats are warnings and build-ups. Acts are wars and attacks that happened.
          </p>
          <div className="fields">
            <label className="field">
              <span>Index for</span>
              <select value={iso3} onChange={(e) => setIso3(e.target.value)}>
                <option value="">The world</option>
                {choices.map((c) => (
                  <option key={c.iso3} value={c.iso3}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="segments" role="group" aria-label="Period">
              <button aria-pressed={!all} onClick={() => setAll(false)}>
                5 years
              </button>
              <button aria-pressed={all} onClick={() => setAll(true)}>
                All since {data.world[0].month.slice(0, 4)}
              </button>
            </div>
          </div>
          {iso3 && data.country ? (
            <LineChart
              label={`Share of articles about risk involving ${name}, by month`}
              labels={own.map((m) => monthLabel(m.month))}
              series={[{ name: "Share of articles", color: BLUE, values: own.map((m) => m.value) }]}
              format={(v) => `${v}%`}
            />
          ) : (
            <LineChart
              label="Threats and acts by month"
              labels={world.map((m) => monthLabel(m.month))}
              series={[
                { name: "Threats", color: BLUE, values: world.map((m) => m.threats) },
                { name: "Acts", color: RED, values: world.map((m) => m.acts) },
              ]}
            />
          )}
          <Stale age={data} source="The risk index" />
          <p className="muted note">
            Source: <SourceLink url="https://www.matteoiacoviello.com/gpr.htm">Caldara and Iacoviello</SourceLink>, CC BY.
            It measures what newspapers write, not danger itself.
          </p>
        </>
      )}
    </section>
  );
}
