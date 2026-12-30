/** The countries of the globe, from the bundled countries.geojson. */
import { geoArea, geoCentroid, geoDistance } from "d3-geo";
import type { FeatureCollection, MultiPolygon, Polygon, Position } from "geojson";

export type Land = {
  iso3: string;
  name: string;
  shape: Polygon | MultiPolygon;
  /** The same with fewer points, for when the whole globe is in view. */
  coarse: MultiPolygon;
  /** Middle of its largest piece, where the name goes. */
  middle: [number, number];
  /** Width of a circle as large as its largest piece, in radians. */
  size: number;
  /** A cap around all of it, to skip what is out of sight. */
  cap: { at: [number, number]; radius: number };
};
export type Source = FeatureCollection<Polygon | MultiPolygon, { iso3: string; name: string }>;

const pieces = (shape: Land["shape"]): Position[][][] => (shape.type === "Polygon" ? [shape.coordinates] : shape.coordinates);

const GRID = 0.25; // degrees: about a pixel when the whole globe is on screen
const snap = (x: number) => Math.round(x / GRID) * GRID;
/** Twice the signed area on a flat map; enough to tell which way round a small ring runs. */
const winding = (ring: Position[]) => ring.reduce((sum, [x, y], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * y, 0);

/** Points moved to a grid, the same way on both sides of a border so that no gap opens. */
function coarsen(shape: Land["shape"]): MultiPolygon {
  const rough = (ring: Position[]) => {
    const points = ring.map(([x, y]) => [snap(x), snap(y)]);
    return points.filter((p, i) => i === 0 || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1]);
  };
  // A ring that shrank to a line, or turned over, would fill the whole globe.
  const kept = (ring: Position[], before: Position[]) => ring.length > 3 && winding(ring) * winding(before) > 0;
  const coordinates = pieces(shape).flatMap((rings) => {
    const [outline, ...holes] = rings.map((r) => ({ ring: rough(r), before: r }));
    return kept(outline.ring, outline.before) ? [[outline, ...holes.filter((h) => kept(h.ring, h.before))].map((r) => r.ring)] : [];
  });
  return { type: "MultiPolygon", coordinates };
}

export function readLands(source: Source): Land[] {
  return source.features.map(({ properties: { iso3, name }, geometry: shape }) => {
    const [area, main] = pieces(shape)
      .map((coordinates) => ({ type: "Polygon" as const, coordinates }))
      .map((p) => [geoArea(p), p] as const)
      .reduce((a, b) => (b[0] > a[0] ? b : a));
    const at = geoCentroid(shape);
    let radius = 0;
    for (const [outline] of pieces(shape)) for (const p of outline) radius = Math.max(radius, geoDistance(at, p as [number, number]));
    return { iso3, name, shape, coarse: coarsen(shape), middle: geoCentroid(main), size: 2 * Math.sqrt(area / Math.PI), cap: { at, radius } };
  });
}

/** A color number for each country. Countries with a border in common always differ. */
export function paint(lands: Land[], colors: number): Map<string, number> {
  const owners = new Map<string, Set<string>>(); // neighbours share the exact points of their border
  for (const { iso3, shape } of lands) {
    for (const ring of pieces(shape).flat()) for (const p of ring) {
      const key = p.join();
      owners.set(key, (owners.get(key) ?? new Set()).add(iso3));
    }
  }
  const next = new Map(lands.map((l) => [l.iso3, new Set<string>()]));
  for (const met of owners.values()) {
    if (met.size > 1) for (const a of met) for (const b of met) if (a !== b) next.get(a)!.add(b);
  }
  const painted = new Map<string, number>();
  const used = Array<number>(colors).fill(0);
  // Those with the most neighbours choose first, while there is still a choice.
  for (const { iso3 } of lands.toSorted((a, b) => next.get(b.iso3)!.size - next.get(a.iso3)!.size)) {
    const taken = new Set([...next.get(iso3)!].map((n) => painted.get(n)));
    const free = used.map((_, c) => c).filter((c) => !taken.has(c));
    const color = (free.length ? free : used.map((_, c) => c)).reduce((a, b) => (used[b] < used[a] ? b : a));
    painted.set(iso3, color);
    used[color]++;
  }
  return painted;
}
