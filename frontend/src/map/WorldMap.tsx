import type { FeatureCollection } from "geojson";
import { Map as MapLibre, setWorkerUrl, type StyleSpecification } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { useEffect, useRef, useState } from "react";
import type { CountryScore } from "../api";
import { signed } from "../format";
import { useTracker } from "../state";
import { mainlandBounds } from "./bounds";
import { colorFor, NO_DATA } from "./colors";
import { Legend } from "./Legend";

setWorkerUrl(workerUrl);

const OCEAN = "#0b1b28";
const flag = (name: string) => ["boolean", ["feature-state", name], false];

/** Everything is bundled: no tiles, sprites, glyphs or scripts from anywhere else. */
const STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: "ocean", type: "background", paint: { "background-color": OCEAN } }],
} satisfies StyleSpecification;

type Props = { shapes: FeatureCollection | undefined; countries: CountryScore[] | undefined };
type Hover = { iso3: string; x: number; y: number };

export function WorldMap({ shapes, countries }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibre | null>(null); // set once the shapes are in
  const [hover, setHover] = useState<Hover | null>(null);
  const { selected, select, flight } = useTracker();

  useEffect(() => {
    if (!shapes) return;
    const m = new MapLibre({
      container: box.current!,
      style: STYLE,
      bounds: [-168, -56, 180, 78],
      minZoom: 0.5,
      maxZoom: 9,
      renderWorldCopies: false,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    });
    m.touchZoomRotate.disableRotation();
    m.on("load", () => {
      m.addSource("countries", { type: "geojson", data: shapes, promoteId: "iso3" });
      m.addLayer({
        id: "fills",
        type: "fill",
        source: "countries",
        paint: {
          "fill-color": ["to-color", ["coalesce", ["feature-state", "color"], NO_DATA]] as never,
          "fill-opacity": ["case", flag("hover"), 0.85, 1] as never,
        },
      });
      m.addLayer({
        id: "borders",
        type: "line",
        source: "countries",
        paint: {
          "line-color": ["case", flag("selected"), "#ffffff", flag("hover"), "#c4d2dc", OCEAN] as never,
          "line-width": ["case", flag("selected"), 2.2, flag("hover"), 1.4, 0.6] as never,
        },
      });
      setMap(m);
    });
    m.on("mousemove", (e) => {
      if (!m.getLayer("fills")) return;
      const id = m.queryRenderedFeatures(e.point, { layers: ["fills"] })[0]?.id as string | undefined;
      m.getCanvas().style.cursor = id ? "pointer" : "";
      setHover(id ? { iso3: id, x: e.point.x, y: e.point.y } : null);
    });
    m.on("mouseout", () => setHover(null));
    m.on("click", (e) => {
      if (!m.getLayer("fills")) return;
      select((m.queryRenderedFeatures(e.point, { layers: ["fills"] })[0]?.id as string) ?? null);
    });
    return () => {
      setMap(null);
      m.remove();
    };
    // `select` is stable in behaviour; rebuilding the map for a new closure would lose the view
  }, [shapes]);

  useEffect(() => {
    if (!map) return;
    for (const c of countries ?? [])
      map.setFeatureState({ source: "countries", id: c.iso3 }, { color: colorFor(c.score) });
  }, [map, countries]);

  useFlag(map, "hover", hover?.iso3 ?? null);
  useFlag(map, "selected", selected);

  useEffect(() => {
    const shape = flight && shapes?.features.find((f) => f.properties?.iso3 === flight.iso3);
    const bounds = shape && mainlandBounds(shape);
    if (map && bounds) map.fitBounds(bounds, { padding: 60, maxZoom: 5.5 });
  }, [map, flight, shapes]);

  const hovered = hover && countries?.find((c) => c.iso3 === hover.iso3);
  const hoveredName = hovered?.name ?? shapes?.features.find((f) => f.properties?.iso3 === hover?.iso3)?.properties?.name;
  return (
    <div className="map">
      <div ref={box} className="map-canvas" />
      {hover && (
        <div className="tooltip" style={{ left: hover.x, top: hover.y }}>
          <strong>{hoveredName}</strong>
          {hovered?.score != null ? (
            <span>
              Tension {hovered.score.toFixed(0)}
              {hovered.change !== null && ` (${signed(hovered.change)})`}
            </span>
          ) : (
            <span>Not enough data</span>
          )}
        </div>
      )}
      <Legend />
    </div>
  );
}

/** Keep one boolean feature-state on exactly one country. */
function useFlag(map: MapLibre | null, name: string, iso3: string | null) {
  useEffect(() => {
    if (!map || !iso3) return;
    map.setFeatureState({ source: "countries", id: iso3 }, { [name]: true });
    return () => {
      // On unmount the map may already be gone, and its style with it.
      if (map.style) map.setFeatureState({ source: "countries", id: iso3 }, { [name]: false });
    };
  }, [map, name, iso3]);
}
