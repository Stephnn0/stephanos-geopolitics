import type { Feature, Position } from "geojson";

export type Box = [west: number, south: number, east: number, north: number];

function ringBox(ring: Position[]): Box {
  const lons = ring.map((p) => p[0]);
  const lats = ring.map((p) => p[1]);
  return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
}

const area = ([w, s, e, n]: Box) => (e - w) * (n - s);

/** Bounding box of a country's largest polygon, so overseas parts do not zoom the map out. */
export function mainlandBounds({ geometry: g }: Feature): Box | null {
  const polygons = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  return polygons.map((p) => ringBox(p[0])).reduce<Box | null>((a, b) => (a && area(a) >= area(b) ? a : b), null);
}
