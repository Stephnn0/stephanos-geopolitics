/** Where the globe is turned to, and the movements that change it. */
import { type GeoProjection, geoContains, geoDistance, geoInterpolate, geoOrthographic } from "d3-geo";
import type { Land } from "./shapes";

/** The place facing you, in degrees. At zoom 1 the whole globe fits. */
export type View = { lon: number; lat: number; zoom: number };

const FAR = 85; // the poles stay up and down
export const ZOOM = { least: 1, most: 60 };

const between = (least: number, x: number, most: number) => Math.min(most, Math.max(least, x));
const DEGREES = 180 / Math.PI;

/** Follows a finger: `radius` is the globe's on screen, in the same pixels as the drag. */
export function turn(view: View, dx: number, dy: number, radius: number): View {
  const lat = between(-FAR, view.lat + (dy / radius) * DEGREES, FAR);
  // A line of latitude is shorter near the poles, so the same drag turns further.
  const lon = view.lon - ((dx / radius) * DEGREES) / Math.max(0.3, Math.cos(view.lat / DEGREES));
  return { ...view, lat, lon: ((((lon + 180) % 360) + 360) % 360) - 180 };
}

/** Zooms in or out around a point, given from the middle of the globe. */
export function zoomBy(view: View, factor: number, x: number, y: number, radius: number, most = ZOOM.most): View {
  const zoom = between(ZOOM.least, view.zoom * factor, most);
  if (zoom === view.zoom) return view;
  const part = 1 - view.zoom / zoom;
  return { ...turn(view, -x * part || 0, -y * part || 0, radius), zoom };
}

/** The view that shows a country whole, with some of what is around it. */
export function viewOf({ middle: [lon, lat], size }: Pick<Land, "middle" | "size">): View {
  return { lon, lat: between(-FAR, lat, FAR), zoom: between(1.3, 0.6 / size, 24) };
}

/** A point of the flight from one view to another; `t` runs from 0 to 1. */
export function flight(from: View, to: View, t: number): View {
  if (t <= 0) return from;
  if (t >= 1) return to;
  const a: [number, number] = [from.lon, from.lat];
  const b: [number, number] = [to.lon, to.lat];
  const [lon, lat] = geoInterpolate(a, b)(t);
  const straight = from.zoom * (to.zoom / from.zoom) ** t;
  const rise = 1 + geoDistance(a, b) * Math.sin(Math.PI * t) * Math.log2(Math.max(from.zoom, to.zoom, 1));
  return { lon, lat: between(-FAR, lat, FAR), zoom: between(ZOOM.least, straight / rise, ZOOM.most) };
}

/** How the globe is drawn, for a globe of this radius in the middle of a canvas. */
export const projectionOf = (view: View, radius: number, width: number, height: number): GeoProjection =>
  geoOrthographic().rotate([-view.lon, -view.lat]).scale(radius * view.zoom).translate([width / 2, height / 2]).clipAngle(90).precision(0);

/** Countries narrower than this many pixels get a dot, and can be hit near it. */
export const TINY = 9;
const REACH = 11;

/** The country at a point of the screen. */
export function landAt(lands: Land[], projection: GeoProjection, x: number, y: number): Land | null {
  const radius = projection.scale();
  const [cx, cy] = projection.translate();
  if (Math.hypot(x - cx, y - cy) > radius) return null;
  const place = projection.invert!([x, y])!;
  let nearest: Land | null = null;
  let distance = REACH / radius;
  for (const land of lands) {
    if (land.size * radius >= TINY) continue;
    const d = geoDistance(place, land.middle);
    if (d < distance) [nearest, distance] = [land, d];
  }
  return nearest ?? lands.find((l) => geoDistance(place, l.cap.at) <= l.cap.radius && geoContains(l.shape, place)) ?? null;
}
