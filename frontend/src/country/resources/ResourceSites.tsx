import { useMemo, useState } from "react";
import type { ResourceKind, Resources } from "../../api";
import { Loading } from "../../panels/Loading";
import { SourceLink } from "../../panels/SourceLink";
import { useResources } from "../../queries";
import type { Spot } from "../map/draw";
import { LandMap } from "../map/LandMap";
import { capacity, describe, firstShown, type Kind, kindsIn, type Mark, minerals, power } from "./kinds";

const LARGEST = 8;
const MINERALS = 12;

type Props = { iso3: string; name: string };

/** Where a country's resources are: a map, with a count for each kind that also turns it on and off. */
export function ResourceSites({ iso3, name }: Props) {
  const { data, isError } = useResources(iso3);
  if (isError) return <p className="muted">The resource map is unavailable right now.</p>;
  if (!data) return <Loading label="Loading the resource map" rows={6} />;
  return kindsIn(data).length > 0 ? <Sites key={iso3} iso3={iso3} name={name} all={data} />
    : <p className="muted">No power plants, data centers, deposits or fields are listed for {name}.</p>;
}

function Sites({ iso3, name, all }: Props & { all: Resources }) {
  const kinds = kindsIn(all);
  const [shown, setShown] = useState(() => firstShown(all));
  const [chosen, setChosen] = useState<Spot | null>(null);
  // Kinds with the most marks go first, underneath the rare ones.
  const spots = useMemo(() => kinds.filter((k) => shown.includes(k.key)).sort((a, b) => all[b.key]!.length - all[a.key]!.length)
    .flatMap((kind): Spot[] => all[kind.key]!.map((point) => ({ kind, point }))), [all, shown]);
  const largest = spots.filter((s) => typeof s.point[3] === "number").sort((a, b) => (b.point[3] as number) - (a.point[3] as number)).slice(0, LARGEST);
  const mined = minerals(all.minerals).slice(0, MINERALS);
  const toggle = (key: ResourceKind) => {
    setShown(shown.includes(key) ? shown.filter((k) => k !== key) : [...shown, key]);
    if (chosen?.kind.key === key) setChosen(null);
  };
  const everything = shown.length === kinds.length;
  return (
    <section className="resources" aria-label="Where the resources are">
      <header>
        <h3>Where they are</h3>
        <button className="text-link" onClick={() => setShown(everything ? [] : kinds.map((k) => k.key))}>{everything ? "Hide all" : "Show all"}</button>
      </header>
      <ul className="resource-kinds">
        {kinds.map((k) => (
          <li key={k.key}><Tile kind={k} count={all[k.key]!.length} megawatts={capacity(all[k.key]!)} on={shown.includes(k.key)} onToggle={() => toggle(k.key)} /></li>
        ))}
      </ul>
      <LandMap iso3={iso3} label={`Map of resources in ${name}`} describe={describe} spots={spots} chosen={chosen} onChoose={setChosen} />
      <div className="columns">
        {largest.length > 0 && (
          <section aria-label="Largest power plants shown">
            <h4>Largest power plants shown</h4>
            <ol className="resource-largest">
              {largest.map((s) => (
                <li key={`${s.kind.key} ${s.point.join()}`}>
                  <button aria-pressed={chosen?.point === s.point} onClick={() => setChosen(s)}>
                    <Shape mark={s.kind.mark} color={s.kind.color} />
                    <span>{s.point[2]} <small>{s.kind.one}</small></span>
                    <strong className="number">{power(s.point[3] as number)}</strong>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        )}
        {mined.length > 0 && (
          <section aria-label="Minerals">
            <h4>Minerals, by number of major deposits</h4>
            <ul className="resource-minerals">{mined.map(([m, n]) => <li key={m}><span>{m}</span> <strong>{n}</strong></li>)}</ul>
          </section>
        )}
      </div>
      <Sources />
    </section>
  );
}

function Tile({ kind, count, megawatts, on, onToggle }: { kind: Kind; count: number; megawatts: number | null; on: boolean; onToggle: () => void }) {
  return (
    <button aria-pressed={on} onClick={onToggle}>
      <Shape mark={kind.mark} color={kind.color} />
      <strong>{count.toLocaleString("en")}</strong>{" "}
      <span>{count === 1 ? kind.one : kind.many}</span>{" "}
      {megawatts !== null && megawatts > 0 && <small>{power(megawatts)}</small>}
    </button>
  );
}

const PATHS: Record<Mark, string> = { circle: "M10 3A7 7 0 1 1 10 17 7 7 0 0 1 10 3Z", square: "M4 4H16V16H4Z", diamond: "M10 2 18 10 10 18 2 10Z", triangle: "M10 3 18 17H2Z" };
const Shape = ({ mark, color }: { mark: Mark; color: string }) => <svg className="symbol" viewBox="0 0 20 20" aria-hidden="true"><path d={PATHS[mark]} fill={color} /></svg>;

function Sources() {
  return (
    <p className="muted note">
      These lists are not complete, and some countries report far more than others. A larger circle is a more powerful plant.
      Power plants: <SourceLink url="https://datasets.wri.org/dataset/globalpowerplantdatabase">World Resources Institute</SourceLink>, 2021.
      Working nuclear plants: <SourceLink url="https://github.com/cristianst85/GeoNuclearData">GeoNuclearData</SourceLink>, early 2024.
      Data centers: © <SourceLink url="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</SourceLink>, December 2026, where each building may count.
      Mineral deposits: <SourceLink url="https://mrdata.usgs.gov/major-deposits/">US Geological Survey</SourceLink>, 2005; some are mined out or were never mined.
      Oil and gas fields: <SourceLink url="https://www.wikidata.org/">Wikidata</SourceLink>, mostly complete for the United States only.
    </p>
  );
}
