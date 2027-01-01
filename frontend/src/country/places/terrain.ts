/** Mountains, deserts, lakes and rivers of the world, from the bundled terrain.json. */
import { useQuery } from "@tanstack/react-query";
import { geoArea, geoDistance } from "d3-geo";
import type { Land } from "../../globe/shapes";
import type { LineString, MultiLineString, MultiPolygon, Polygon, Position } from "geojson";

type Shape = Polygon | MultiPolygon | LineString | MultiLineString;
export type TerrainKind = "mountains" | "desert" | "lakes" | "rivers";
export type Terrain = { key: TerrainKind; label: string; color: string; line: boolean; shapes: { shape: Shape; at: [number, number]; radius: number }[] };

/** In the order they are drawn. */
export const KINDS: Omit<Terrain, "shapes">[] = [
  { key: "desert", label: "Deserts", color: "#d9b45a4d", line: false },
  { key: "mountains", label: "Mountains", color: "#c98a5a59", line: false },
  { key: "rivers", label: "Rivers", color: "#4a9ff5", line: true },
  { key: "lakes", label: "Lakes", color: "#2d74bd", line: false },
];

/** The polygon the way round that d3 expects; null for one that shrank to nothing. */
function turned(rings: Position[][]): Position[][] | null {
  const kept = rings.filter((r) => r.length > 3);
  if (kept.length === 0 || kept[0] !== rings[0]) return null;
  const small = (coordinates: Position[][]) => geoArea({ type: "Polygon", coordinates }) < Math.PI;
  if (small(kept)) return kept;
  const back = kept.map((r) => r.toReversed());
  return small(back) ? back : null;
}

export function readTerrain(source: Record<TerrainKind, Shape[]>): Terrain[] {
  return KINDS.map((kind) => ({
    ...kind,
    shapes: source[kind.key].flatMap((shape) => {
      let use = shape;
      if (shape.type === "Polygon" || shape.type === "MultiPolygon") {
        const coordinates = (shape.type === "Polygon" ? [shape.coordinates] : shape.coordinates).map(turned).filter((p) => p !== null);
        if (coordinates.length === 0) return [];
        use = { type: "MultiPolygon", coordinates };
      }
      const points = pointsOf(use);
      const at = points[Math.floor(points.length / 2)];
      return [{ shape: use, at, radius: points.reduce((most, p) => Math.max(most, geoDistance(at, p)), 0) }];
    }),
  }));
}

const pointsOf = (shape: Shape) => (shape.type === "LineString" ? shape.coordinates : shape.type === "MultiPolygon" ? shape.coordinates.flat(2) : shape.coordinates.flat()) as [number, number][];

/** Whether a point lies in a ring, on a flat map. Asking on the globe takes half a second for a whole country. */
function inside(ring: Position[], [x, y]: [number, number]): boolean {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[ax, ay], [bx, by]] = [ring[i], ring[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
}

/** Whether any of it lies in a country. */
export function touches({ shapes }: Terrain, { coarse, middle }: Pick<Land, "coarse" | "middle">): boolean {
  const outlines = coarse.coordinates.map(([ring]) => {
    const [xs, ys] = [ring.map((p) => p[0]), ring.map((p) => p[1])];
    return { ring, west: Math.min(...xs), east: Math.max(...xs), south: Math.min(...ys), north: Math.max(...ys) };
  });
  return shapes.some(({ shape }) =>
    (shape.type === "MultiPolygon" && shape.coordinates.some(([ring]) => inside(ring, middle))) ||
    pointsOf(shape).some((p) => outlines.some((o) => p[0] > o.west && p[0] < o.east && p[1] > o.south && p[1] < o.north && inside(o.ring, p))));
}

async function loadTerrain(signal: AbortSignal): Promise<Terrain[]> {
  const resp = await fetch("/terrain.json", { signal });
  if (!resp.ok) throw new Error(`terrain.json: HTTP ${resp.status}`);
  return readTerrain(await resp.json());
}

export const useTerrain = () => useQuery({ queryKey: ["terrain"], queryFn: ({ signal }) => loadTerrain(signal), staleTime: Infinity });
