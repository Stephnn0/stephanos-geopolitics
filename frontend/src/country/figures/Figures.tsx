import { useState } from "react";
import { segments } from "../../charts/line";
import { LineChart } from "../../charts/LineChart";
import { Loading } from "../../panels/Loading";
import { SourceLink } from "../../panels/SourceLink";
import { Stale } from "../../panels/Stale";
import { useSeries } from "../../queries";
import { FIGURES, latest, say, SECTORS, sectors, trimmed } from "./model";

const LINE = "#3987e5";

/** One tile for each figure, with its line since 2000. The one chosen is drawn large. */
export function Figures({ iso3, block }: { iso3: string; block: keyof typeof FIGURES }) {
  const { data, isPending } = useSeries(iso3);
  const [chosen, setChosen] = useState<string | null>(null);
  if (!data) return isPending ? <Loading label="Loading figures" rows={3} /> : <p className="muted">The World Bank could not be reached.</p>;
  const shown = FIGURES[block].flatMap((f) => {
    const values = data.figures[f.key];
    const now = values && latest(values);
    return now ? [{ ...f, ...trimmed(data.years, values), now, year: data.years[now.at] }] : [];
  });
  if (shown.length === 0) return <p className="muted">The World Bank has no such figures for this place.</p>;
  const open = shown.find((f) => f.key === chosen) ?? shown[0];
  return (
    <section className="figures" aria-label="Figures since 2000">
      <ul className="figure-tiles">
        {shown.map((f) => (
          <li key={f.key}>
            <button aria-pressed={f === open} onClick={() => setChosen(f.key)}>
              <span>{f.label}</span>{" "}
              <strong>{say(f.now.value, f.unit)}</strong>{" "}
              <small>{f.year}</small>
              <Spark values={f.values} />
            </button>
          </li>
        ))}
      </ul>
      <div className="figure-open">
        <h4>{open.label}{open.about && <small> {open.about}</small>}</h4>
        <LineChart
          key={open.key} label={`${open.label} by year`} labels={open.years.map(String)}
          series={[{ name: open.label, color: LINE, values: open.values }]} format={(v) => say(v, open.unit)}
        />
      </div>
      <Stale age={data} source="The World Bank" />
      <p className="muted note"><SourceLink url="https://data.worldbank.org/">World Bank</SourceLink>, CC BY 4.0</p>
    </section>
  );
}

function Spark({ values }: { values: (number | null)[] }) {
  const known = values.filter((v) => v !== null);
  const [min, max] = [Math.min(...known), Math.max(...known)];
  const { line, dots } = segments(values, max > min ? max : min + 1, min);
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d={line} /><path className="dots" d={dots} />
    </svg>
  );
}

/** How much of the economy is services, industry and farming, with a year to slide through. */
export function Sectors({ iso3 }: { iso3: string }) {
  const { data } = useSeries(iso3);
  const [at, setAt] = useState<number | null>(null);
  const rows = data ? sectors(data) : [];
  if (rows.length === 0) return null;
  const { year, shares } = rows[Math.min(at ?? rows.length - 1, rows.length - 1)];
  return (
    <section className="sectors" aria-label="What the economy is made of">
      <h3>What it is made of</h3>
      <div className="stack" aria-hidden="true">
        {SECTORS.map((s, i) => <i key={s.key} style={{ flexGrow: Math.max(0, shares[i]), background: s.color }} />)}
      </div>
      <ul className="stack-key">
        {SECTORS.map((s, i) => <li key={s.key}><i style={{ background: s.color }} /> {s.label} <b>{shares[i].toFixed(0)}%</b></li>)}
      </ul>
      <label className="year-slider">
        <span>Year</span>
        <input type="range" min={0} max={rows.length - 1} value={at ?? rows.length - 1} aria-valuetext={String(year)} onChange={(e) => setAt(+e.target.value)} />
        <output>{year}</output>
      </label>
    </section>
  );
}
