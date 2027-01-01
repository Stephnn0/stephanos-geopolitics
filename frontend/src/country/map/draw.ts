/** Draws the map of one country on a canvas: the land around it, its terrain, and the points. */
import { type GeoProjection, geoArea, geoDistance, geoPath } from "d3-geo";
import type { Land } from "../../globe/shapes";
import { projectionOf, type View, ZOOM } from "../../globe/view";
import type { Terrain } from "../places/terrain";

export type Mark = "circle" | "square" | "diamond" | "triangle";
/** [latitude, longitude, name, how large it is or what it holds] */
export type Point = [lat: number, lon: number, name: string, extra: number | string | null];
export type Style = { key: string; one: string; color: string; mark: Mark };
/** `r` when its size is not megawatts; `named` writes its name on the map where there is room. */
export type Spot = { kind: Style; point: Point; r?: number; named?: boolean };
export type Placed = Spot & { x: number; y: number; r: number };

export const CLOSEST = 600; // closer than the globe goes, for Singapore and for cities full of data centers
const MANY = 700; // marks at once from which they are drawn smaller, until the map is zoomed in

/** The view that shows a country whole. Small parts across an ocean, such as French Guiana, are left for the person to find. */
export function fit(land: Land, width: number, height: number): View {
  const polygons = land.shape.type === "Polygon" ? [land.shape.coordinates] : land.shape.coordinates;
  const parts = polygons.map((coordinates) => ({ outline: coordinates[0] as [number, number][], area: geoArea({ type: "Polygon", coordinates }) }));
  const main = parts.reduce((a, b) => (b.area > a.area ? b : a));
  const reach = 1.3 * Math.max(...main.outline.map((p) => geoDistance(p, land.middle)));
  const points = parts.filter((p) => p.area > main.area / 4 || geoDistance(p.outline[0], land.middle) < reach).flatMap((p) => p.outline);
  let view: View = { lon: land.middle[0], lat: land.middle[1], zoom: 1 };
  const radius = Math.min(width, height) / 2;
  for (let i = 0; i < 2; i++) { // the second time from the middle found the first time
    const flat = projectionOf({ ...view, zoom: 1 }, radius, width, height).clipAngle(null as never);
    const on = points.map((p) => flat(p)!);
    const [xs, ys] = [on.map((p) => p[0]), on.map((p) => p[1])];
    const ends = [xs.reduce((a, b) => Math.min(a, b)), xs.reduce((a, b) => Math.max(a, b)), ys.reduce((a, b) => Math.min(a, b)), ys.reduce((a, b) => Math.max(a, b))];
    const [lon, lat] = flat.invert!([(ends[0] + ends[1]) / 2, (ends[2] + ends[3]) / 2])!;
    const zoom = 0.9 * Math.min(width / Math.max(1e-6, ends[1] - ends[0]), height / Math.max(1e-6, ends[3] - ends[2]));
    view = { lon, lat, zoom: Math.min(CLOSEST, Math.max(ZOOM.least, zoom)) };
  }
  return view;
}

const HIT = 9; // px beyond a point that still count as on it

/** Half the width of a mark. Plants are sized by their power, so the area tells it. */
export function sizeOf(point: Point, zoom: number, count = 0): number {
  const base = zoom > 12 ? 4 : count > MANY && zoom < 6 ? 2 : 3;
  return typeof point[3] === "number" ? Math.min(13, base - 0.5 + Math.sqrt(point[3]) / (base === 2 ? 9 : 7)) : base + 0.5;
}

/** The points in view, where they stand on the screen. */
export function place(spots: Spot[], view: View, projection: GeoProjection, width: number, height: number): Placed[] {
  return spots.flatMap((s) => {
    const at: [number, number] = [s.point[1], s.point[0]];
    if (geoDistance([view.lon, view.lat], at) > Math.PI / 2) return [];
    const [x, y] = projection(at)!;
    const r = s.r ?? sizeOf(s.point, view.zoom, spots.length);
    return x < -r || y < -r || x > width + r || y > height + r ? [] : [{ ...s, x, y, r }];
  });
}

/** The nearest mark at a place, the smaller one where two are as near. */
export function spotAt(placed: Placed[], x: number, y: number): Placed | null {
  let best: Placed | null = null;
  let least = HIT;
  for (const p of placed) {
    const away = Math.max(0, Math.hypot(p.x - x, p.y - y) - p.r) + p.r / 100;
    if (away < least) [best, least] = [p, away];
  }
  return best;
}

function trace(ctx: CanvasRenderingContext2D, mark: Mark, x: number, y: number, r: number) {
  if (mark === "circle") { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 2 * Math.PI); }
  else if (mark === "square") ctx.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
  else {
    const corners = mark === "diamond" ? [[0, -1.25], [1.25, 0], [0, 1.25], [-1.25, 0]] : [[0, -1.2], [1.1, 0.8], [-1.1, 0.8]];
    corners.forEach(([dx, dy], i) => (i ? ctx.lineTo(x + dx * r, y + dy * r) : ctx.moveTo(x + dx * r, y + dy * r)));
    ctx.closePath();
  }
}

const stamps = new Map<string, HTMLCanvasElement>();
/** A mark drawn once and then copied: tracing thousands of them in every frame is too slow. */
function stamp({ key, color, mark }: Style, r: number, sharp: number): HTMLCanvasElement {
  const id = `${key} ${r} ${sharp}`;
  let made = stamps.get(id);
  if (!made) {
    made = document.createElement("canvas");
    made.width = made.height = Math.ceil((r * 1.3 + 1) * 2 * sharp);
    const ctx = made.getContext("2d")!;
    ctx.setTransform(sharp, 0, 0, sharp, made.width / 2, made.height / 2);
    ctx.beginPath(); trace(ctx, mark, 0, 0, r);
    ctx.globalAlpha = 0.85; ctx.fillStyle = color; ctx.fill();
    ctx.globalAlpha = r < 3 ? 0.45 : 0.9; ctx.strokeStyle = "#0d1826"; ctx.lineWidth = 0.7; ctx.stroke();
    stamps.set(id, made);
  }
  return made;
}

export type Scene = { lands: Land[]; iso3: string; view: View; projection: GeoProjection; placed: Placed[]; chosen: Point | null; sharp: number; terrain?: Terrain[]; named?: boolean };

/** Rings are closed with a line to their start, because closePath gets slow in a path with hundreds of islands. */
function outlines(ctx: CanvasRenderingContext2D) {
  let start: [number, number] = [0, 0];
  return {
    beginPath: () => ctx.beginPath(),
    moveTo: (x: number, y: number) => { start = [x, y]; ctx.moveTo(x, y); },
    lineTo: (x: number, y: number) => ctx.lineTo(x, y),
    arc: (x: number, y: number, r: number, from: number, to: number) => ctx.arc(x, y, r, from, to),
    closePath: () => ctx.lineTo(...start),
  };
}

export function drawMap(ctx: CanvasRenderingContext2D, { lands, iso3, view, projection, placed, chosen, sharp, terrain = [], named = false }: Scene) {
  const [cx, cy] = projection.translate();
  const sight = Math.asin(Math.min(1, Math.hypot(cx, cy) / projection.scale()));
  const near = lands.filter((l) => geoDistance([view.lon, view.lat], l.cap.at) < sight + l.cap.radius);
  const path = geoPath(projection, outlines(ctx));
  ctx.fillStyle = "#0f2a45"; ctx.fillRect(0, 0, cx * 2, cy * 2);
  const fill = (some: Land[], color: string, line: string, width: number) => {
    ctx.beginPath();
    for (const l of some) path(l.shape);
    ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = line; ctx.lineWidth = width; ctx.lineJoin = "round"; ctx.stroke();
  };
  fill(near.filter((l) => l.iso3 !== iso3), "#1c3046", "#0d1826", 0.8);
  fill(near.filter((l) => l.iso3 === iso3), "#35506d", "#9db4cc", 1.2);
  for (const { color, line, shapes } of terrain) {
    ctx.beginPath();
    for (const s of shapes) if (geoDistance([view.lon, view.lat], s.at) < sight + s.radius) path(s.shape);
    if (line) { ctx.strokeStyle = color; ctx.lineWidth = Math.min(2.5, 0.6 + view.zoom / 25); ctx.stroke(); }
    else { ctx.fillStyle = color; ctx.fill(); }
  }
  if (terrain.length > 0) { // the border again, over the mountains
    ctx.beginPath();
    for (const l of near) if (l.iso3 === iso3) path(l.shape);
    ctx.strokeStyle = "#9db4cc"; ctx.lineWidth = 1.2; ctx.stroke();
  }

  for (const { kind, x, y, r } of placed) {
    const image = stamp(kind, Math.round(r * 2) / 2, sharp);
    const side = image.width / sharp;
    ctx.drawImage(image, x - side / 2, y - side / 2, side, side);
  }
  const at = placed.find((p) => p.point === chosen);
  if (at) {
    ctx.beginPath(); trace(ctx, at.kind.mark, at.x, at.y, at.r + 1);
    ctx.fillStyle = at.kind.color; ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.5; ctx.stroke();
  }
  if (named) write(ctx, near.filter((l) => l.iso3 !== iso3), projection, placed, cx * 2, cy * 2);
}

export type Box = { left: number; top: number; right: number; bottom: number };
/** Takes the place if nothing written before is in the way. */
export function claim(taken: Box[], box: Box): boolean {
  if (taken.some((b) => box.left < b.right && box.right > b.left && box.top < b.bottom && box.bottom > b.top)) return false;
  taken.push(box);
  return true;
}

const FONT = '"Nunito Variable", system-ui, sans-serif';
function write(ctx: CanvasRenderingContext2D, around: Land[], projection: GeoProjection, placed: Placed[], width: number, height: number) {
  const taken: Box[] = [];
  const text = (words: string, x: number, y: number, color: string) => {
    ctx.lineJoin = "round"; ctx.lineWidth = 3; ctx.strokeStyle = "#0d1826cc"; ctx.strokeText(words, x, y);
    ctx.fillStyle = color; ctx.fillText(words, x, y);
  };
  ctx.textBaseline = "middle";
  ctx.font = `650 13px ${FONT}`;
  for (const { point, named, x, y, r } of placed) {
    if (!named) continue;
    const wide = ctx.measureText(point[2]).width;
    const left = x + r + 4 + wide > width ? x - r - 4 - wide : x + r + 4;
    if (claim(taken, { left, right: left + wide, top: y - 8, bottom: y + 8 })) text(point[2], left, y, "#e8eef5");
  }
  ctx.font = `600 12px ${FONT}`;
  for (const l of around) {
    if (l.size * projection.scale() < 40) continue;
    const [x, y] = projection(l.middle) ?? [-1, -1];
    const wide = ctx.measureText(l.name).width;
    const box = { left: x - wide / 2 - 6, right: x + wide / 2 + 6, top: y - 9, bottom: y + 9 };
    if (box.left > 0 && box.right < width && box.top > 0 && box.bottom < height && claim(taken, box)) text(l.name, box.left + 6, y, "#a3b4c6");
  }
}
