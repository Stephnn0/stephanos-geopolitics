import { useMemo, useState } from "react";
import { usePlaces } from "../../queries";
import { useLands } from "../../globe/useLands";
import { useTracker } from "../../state";
import { SourceLink } from "../../panels/SourceLink";
import type { Point, Spot, Style } from "../map/draw";
import { LandMap } from "../map/LandMap";
import { touches, type TerrainKind, useTerrain } from "./terrain";

const CAPITAL: Style = { key: "capital", one: "Capital", color: "#ffd35c", mark: "diamond" };
const CITY: Style = { key: "city", one: "City", color: "#ffffff", mark: "circle" };
const PEAK: Style = { key: "peak", one: "Mountain", color: "#e59a63", mark: "triangle" };
const TOP = 8;

export const people = (n: number) => new Intl.NumberFormat("en", { notation: n >= 10_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(n);
const describe = (kind: Style, [, , name, extra]: Point) => ({
  name,
  text: kind === PEAK ? `Mountain, ${(extra as number).toLocaleString("en")} m` : `${kind.one}, ${people(extra as number)} people in and around it`,
});

type Props = { iso3: string; name: string; onLand?: (iso3: string) => void };

/** The land: its cities, mountains, rivers and deserts, and the countries around it, which open when clicked. */
export function PlacesMap({ iso3, name, onLand }: Props) {
  const { visit } = useTracker();
  const { data } = usePlaces(iso3);
  const { data: world } = useTerrain();
  const land = useLands().data?.lands.find((l) => l.iso3 === iso3);
  // Only what is on this land gets a switch.
  const terrain = useMemo(() => land && world?.filter((t) => touches(t, land)), [world, land]);
  const [hidden, setHidden] = useState<(TerrainKind | "cities" | "peaks")[]>([]);
  const [chosen, setChosen] = useState<Spot | null>(null);
  const on = (key: (typeof hidden)[number]) => !hidden.includes(key);
  const cities = useMemo((): Spot[] => (data?.cities ?? []).map(([lat, lon, city, size, capital]) => ({
    kind: capital ? CAPITAL : CITY, point: [lat, lon, city, size], r: Math.min(12, (capital ? 5 : 3) + Math.sqrt(size) / 900), named: true,
  })), [data]);
  const peaks = useMemo((): Spot[] => (data?.peaks ?? []).map((p) => ({ kind: PEAK, point: p, r: 6, named: true })), [data]);
  const spots = useMemo(() => [...(on("cities") ? cities : []), ...(on("peaks") ? peaks : [])], [cities, peaks, hidden]);
  const drawn = useMemo(() => terrain?.filter((t) => on(t.key)), [terrain, hidden]);
  const switches = [
    ...(cities.length ? [{ key: "cities" as const, label: "Cities", color: CITY.color }] : []),
    ...(peaks.length ? [{ key: "peaks" as const, label: "Peaks", color: PEAK.color }] : []),
    ...(terrain?.toReversed() ?? []),
  ];
  const largest = [...cities].sort((a, b) => (b.point[3] as number) - (a.point[3] as number)).slice(0, TOP);
  const most = (largest[0]?.point[3] as number) || 1;
  return (
    <section className="places" aria-label="Map">
      <ul className="switches" aria-label="Shown on the map">
        {switches.map(({ key, label, color }) => (
          <li key={key}>
            <button aria-pressed={on(key)} onClick={() => setHidden(on(key) ? [...hidden, key] : hidden.filter((h) => h !== key))}>
              <i style={{ background: color.slice(0, 7) }} /> {label}
            </button>
          </li>
        ))}
      </ul>
      <div className="places-grid">
        <LandMap
          iso3={iso3} label={`Map of ${name}`} spots={spots} chosen={chosen} onChoose={setChosen}
          describe={describe} terrain={drawn} named onLand={onLand ?? visit}
        />
        {largest.length > 0 && (
          <div>
            <h4>Largest cities</h4>
            <ol className="bars">
              {largest.map((s) => (
                <li key={s.point[2]}>
                  <button aria-pressed={chosen === s} onClick={() => setChosen(chosen === s ? null : s)}>
                    <span>{s.point[2]}</span>
                    <b className="number">{people(s.point[3] as number)}</b>
                    <i style={{ width: `${(100 * (s.point[3] as number)) / most}%` }} />
                  </button>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
      <p className="muted note">
        <SourceLink url="https://www.naturalearthdata.com/">Natural Earth</SourceLink>. City sizes are older estimates that include suburbs.
      </p>
    </section>
  );
}
