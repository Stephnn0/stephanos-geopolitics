import type { FeatureCollection, Point } from "geojson";
import { type GeoJSONSource, Map as MapLibre, Popup, setWorkerUrl, type StyleSpecification } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CountryScore, TrackerEvent } from "../api";
import { CATEGORIES } from "../categories";
import { signed } from "../format";
import { EventSource, eventText, Symbol } from "../panels/EventText";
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

type Props = {
  shapes: FeatureCollection | undefined;
  countries: CountryScore[] | undefined;
  events: TrackerEvent[] | undefined;
};
type Picked = { at: [number, number]; ids: number[] };
type Hover = { iso3: string; x: number; y: number };

export function WorldMap({ shapes, countries, events }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibre | null>(null); // set once the shapes are in
  const [hover, setHover] = useState<Hover | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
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
      addEventLayers(m);
      setMap(m);
    });
    m.on("mousemove", (e) => {
      if (!m.getLayer("fills")) return;
      const id = m.queryRenderedFeatures(e.point, { layers: ["fills"] })[0]?.id as string | undefined;
      const onDot = m.queryRenderedFeatures(e.point, { layers: DOT_LAYERS }).length > 0;
      m.getCanvas().style.cursor = id || onDot ? "pointer" : "";
      setHover(id ? { iso3: id, x: e.point.x, y: e.point.y } : null);
    });
    m.on("mouseout", () => setHover(null));
    m.on("click", (e) => {
      if (!m.getLayer("fills")) return;
      const dots = m.queryRenderedFeatures(e.point, { layers: DOT_LAYERS });
      const cluster = dots.find((d) => d.properties.cluster);
      const at = (d: (typeof dots)[number]) => (d.geometry as Point).coordinates as [number, number];
      if (cluster) {
        void m
          .getSource<GeoJSONSource>("events")!
          .getClusterExpansionZoom(cluster.properties.cluster_id)
          .then((zoom) => m.easeTo({ center: at(cluster), zoom }));
        return;
      }
      if (dots.length) {
        // Several events often share one city's coordinates, so show everything under the pointer.
        setPicked({ at: at(dots[0]), ids: [...new Set(dots.map((d) => d.properties.id as number))] });
        return;
      }
      setPicked(null);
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

  useEffect(() => {
    map?.getSource<GeoJSONSource>("events")?.setData({
      type: "FeatureCollection",
      features: (events ?? []).map((e) => ({
        type: "Feature",
        properties: { id: e.id, category: e.category, mentions: e.mentions },
        geometry: { type: "Point", coordinates: [e.lon!, e.lat!] },
      })),
    });
  }, [map, events]);

  useFlag(map, "hover", hover?.iso3 ?? null);
  useFlag(map, "selected", selected);

  useEffect(() => {
    const shape = flight && shapes?.features.find((f) => f.properties?.iso3 === flight.iso3);
    const bounds = shape && mainlandBounds(shape);
    if (!map || !bounds) return;
    map.resize(); // opening the country panel has just made the map narrower
    map.fitBounds(bounds, { padding: 60, maxZoom: 5.5 });
  }, [map, flight, shapes]);

  const hovered = hover && countries?.find((c) => c.iso3 === hover.iso3);
  const hoveredName = hovered?.name ?? shapes?.features.find((f) => f.properties?.iso3 === hover?.iso3)?.properties?.name;
  return (
    <div className="map">
      <div ref={box} className="map-canvas" />
      {hover && (
        <div className={hover.x > box.current!.clientWidth - 200 ? "tooltip left" : "tooltip"} style={{ left: hover.x, top: hover.y }}>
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
      {map && picked && (
        <EventPopup map={map} at={picked.at} onClose={() => setPicked(null)} events={onePerArticle(picked.ids, events ?? [])} />
      )}
    </div>
  );
}

const DOT_LAYERS = ["clusters", "dots"];
const PIXELS = 40; // symbol bitmaps are drawn at 2x for sharp edges

function addEventLayers(m: MapLibre) {
  for (const c of CATEGORIES) m.addImage(c.key, drawSymbol(c.shape, c.color), { pixelRatio: 2 });
  m.addSource("events", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
    cluster: true,
    clusterRadius: 38,
    clusterMaxZoom: 6,
  });
  m.addLayer({
    id: "clusters",
    type: "circle",
    source: "events",
    filter: ["has", "point_count"],
    paint: {
      "circle-color": "#0f2230",
      "circle-opacity": 0.88,
      "circle-radius": ["interpolate", ["linear"], ["ln", ["get", "point_count"]], 0.7, 9, 6.5, 21],
      "circle-stroke-color": "#c4d2dc",
      "circle-stroke-width": 1.2,
    },
  });
  // The style names no glyph server, so MapLibre draws these digits with a font on this computer.
  m.addLayer({
    id: "cluster-counts",
    type: "symbol",
    source: "events",
    filter: ["has", "point_count"],
    layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": 11, "text-allow-overlap": true },
    paint: { "text-color": "#e9f0f4" },
  });
  m.addLayer({
    id: "dots",
    type: "symbol",
    source: "events",
    filter: ["!", ["has", "point_count"]],
    layout: {
      "icon-image": ["get", "category"],
      "icon-size": ["interpolate", ["linear"], ["ln", ["max", 1, ["get", "mentions"]]], 0, 0.5, 6, 1.2],
      "icon-allow-overlap": true,
      "symbol-sort-key": ["get", "mentions"],
    },
  });
}

/** A category's shape as a bitmap, with a dark edge so it stands off any land colour. */
function drawSymbol(shape: string, color: string): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PIXELS;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(4, 4);
  ctx.scale((PIXELS - 8) / 20, (PIXELS - 8) / 20);
  const path = new Path2D(shape);
  ctx.lineJoin = "round";
  ctx.lineWidth = 4;
  ctx.strokeStyle = OCEAN;
  ctx.stroke(path);
  ctx.fillStyle = color;
  ctx.fill(path);
  return ctx.getImageData(0, 0, PIXELS, PIXELS);
}

function onePerArticle(ids: number[], events: TrackerEvent[]): TrackerEvent[] {
  const byUrl = new Map(events.filter((e) => ids.includes(e.id)).map((e) => [e.url, e]));
  return [...byUrl.values()].sort((a, b) => b.mentions - a.mentions);
}

type PopupProps = { map: MapLibre; at: [number, number]; events: TrackerEvent[]; onClose: () => void };

/** A MapLibre popup with React inside, so links go through the same checks as everywhere else. */
function EventPopup({ map, at, events, onClose }: PopupProps) {
  const [content] = useState(() => document.createElement("div"));
  const [lon, lat] = at;
  useEffect(() => {
    const popup = new Popup({ closeOnClick: false, maxWidth: "320px" })
      .setLngLat([lon, lat])
      .setDOMContent(content)
      .addTo(map);
    popup.on("close", onClose);
    return () => {
      popup.off("close", onClose);
      popup.remove();
    };
    // `onClose` only clears state, so an older closure does the same thing
  }, [map, lon, lat, content]);

  return createPortal(
    <ul className="items popup">
      {events.length === 0 && <li className="muted">This event is outside the current filter.</li>}
      {events.map((e) => (
        <li key={e.id}>
          <Symbol category={e.category} />
          <span>{eventText(e)}</span>
          <small>
            <EventSource event={e} />, {e.mentions.toLocaleString()} mentions
          </small>
        </li>
      ))}
    </ul>,
    content,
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
