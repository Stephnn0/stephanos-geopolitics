import type { UseQueryResult } from "@tanstack/react-query";
import type { CSSProperties } from "react";
import type { Ranking } from "../api";
import { BLOCKS } from "../blocks";
import { Flag } from "../flags";
import { figure } from "../format";
import { Loading } from "../panels/Loading";
import { SourceLink } from "../panels/SourceLink";
import { Stale } from "../panels/Stale";
import { useTracker } from "../state";
import { LayerPanel } from "./LayerPanel";
import { colorAt, RAMP, type Row, shareOf } from "./ranking";

type Props = { ranking: UseQueryResult<Ranking>; rows: Row[]; narrowed: string; shown: string | null; onPick: (iso3: string) => void; onClose: () => void };

/** One figure for every country: the globe takes its colors, and the list is the legend. */
export function RankingPanel({ ranking: { data, isError, isFetching, refetch }, rows, narrowed, shown, onPick, onClose }: Props) {
  const { metric, setMetric, clearPicked } = useTracker();
  const status = !data ? "" : data.metric.key !== metric && isFetching ? "Loading" : `${rows.length} countries`;
  return (
    <LayerPanel title="Rankings" status={status} onClose={onClose}>
      {!data && !isError && <div className="rank-choice"><Loading label="Loading the ranking" rows={6} /></div>}
      {isError && (
        <p role="alert">
          This figure could not be loaded. <button className="secondary" onClick={() => void refetch()}>Try again</button>
        </p>
      )}
      {data && (
        <>
          <div className="rank-choice">
            <select aria-label="Figure" value={metric} onChange={(e) => setMetric(e.target.value)}>
              {BLOCKS.map((b) => ({ ...b, metrics: data.metrics.filter((m) => m.block === b.key) }))
                .filter((b) => b.metrics.length > 0)
                .map((b) => (
                  <optgroup key={b.key} label={b.label}>
                    {b.metrics.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
                  </optgroup>
                ))}
            </select>
            <div className="ramp" aria-hidden="true"><span>Lowest</span>{RAMP.map((c) => <i key={c} style={{ background: c }} />)}<span>Highest</span></div>
            {narrowed && <p className="muted">Only {narrowed}. <button className="text-link" onClick={clearPicked}>Show all</button></p>}
          </div>
          <ol className="ranks" aria-label={data.metric.label}>
            {rows.map((r) => (
              <li key={r.iso3}>
                <button aria-pressed={shown === r.iso3} onClick={() => onPick(r.iso3)}>
                  <span className="place">{r.rank}</span>
                  <Flag iso2={r.iso2} />
                  <span>{r.name}</span>
                  <strong className="number">{figure(r.value, data.metric.unit)}</strong>
                  <i style={{ "--share": shareOf(r.value, data.countries), background: colorAt(r.rank, data.countries.length) } as CSSProperties} />
                </button>
              </li>
            ))}
          </ol>
          <div className="rank-choice">
            <Stale age={data} source="The World Bank" />
            <p className="muted note">
              {data.metric.unit === "index" ? "Scores from about \u22122.5 (weak) to +2.5 (strong). " : data.metric.unit === "US$" ? "" : `In ${data.metric.unit}. `}
              <SourceLink url="https://data.worldbank.org/">World Bank</SourceLink>, CC BY 4.0. Gray means no recent figure.
            </p>
          </div>
        </>
      )}
    </LayerPanel>
  );
}
