/** Draws the globe on a canvas. */
import { type GeoProjection, geoDistance, geoGraticule10, geoPath } from "d3-geo";
import { flagImage } from "./flagImage";
import type { Land } from "./shapes";
import { TINY, type View } from "./view";

/** A name on the globe. (x, y) is its middle; `dot` ones stand under the dot of a tiny country. */
export type Name = { iso3: string; text: string; x: number; y: number; width: number; dot: boolean };

/** Height of a flag with a name under it. */
const TALL = 34;
const EDGE = 1.2; // radians from the middle; further round, names would lie on the rim
/** From this zoom on, every country is named that does not cover another name. */
const NAME_ALL = 8;

/** The names there is room for, biggest countries first. `lands` must be sorted by size. */
export function placeNames(lands: Land[], view: View, projection: GeoProjection, measure: (text: string) => number, nameOf: (l: Land) => string): Name[] {
  const placed: Name[] = [];
  const [cx, cy] = projection.translate();
  for (const land of lands) {
    const wide = land.size * projection.scale();
    const dot = wide < TINY;
    if (dot && view.zoom < NAME_ALL) break; // the rest are smaller still
    const away = geoDistance([view.lon, view.lat], land.middle);
    if (away > EDGE) continue;
    const [x, middle] = projection(land.middle)!;
    if (x < 0 || middle < 0 || x > cx * 2 || middle > cy * 2) continue;
    const text = nameOf(land);
    const width = measure(text) + 8;
    if (view.zoom < NAME_ALL && width > wide * Math.cos(away) * 1.5) continue;
    const y = dot ? middle + TALL / 2 + 5 : middle;
    if (placed.some((p) => Math.abs(p.x - x) < (p.width + width) / 2 && Math.abs(p.y - y) < TALL)) continue;
    placed.push({ iso3: land.iso3, text, x, y, width, dot });
  }
  return placed;
}

/** Quieter than the history maps' colors, so white names read on all of them. */
export const COLORS = ["#2f6dae", "#b0592c", "#1b8573", "#94701c", "#ad4672", "#3d8440", "#7263b8", "#b14c50"];
const INK = "#ffffff";
const BORDER = "#0d1826";
const NO_PAGE = "#3a4b5e";
/** Countries outside the filter: just lighter than the sea is dark, so the others stand out. */
const OUTSIDE = "#263a50";
const GRID = geoGraticule10();

export type Scene = {
  lands: Land[];
  colors: Map<string, number>;
  /** While a filter is on: the color of each matching country. The rest are gray, and unnamed. */
  fills: Map<string, string> | null;
  view: View;
  projection: GeoProjection;
  /** The country the card is about. */
  shown: string | null;
  /** The country in the news card. */
  lit: string | null;
  countryOf: (iso3: string) => { name: string; iso2: string } | undefined;
  /** Called when a flag that was missing has loaded. */
  redraw: () => void;
  /** While it turns, a globe seen whole is drawn with fewer points. */
  moving: boolean;
};

export function draw(ctx: CanvasRenderingContext2D, { lands, colors, fills, view, projection, shown, lit, countryOf, redraw, moving }: Scene) {
  const coarse = moving && view.zoom < 2.5;
  const radius = projection.scale();
  const [cx, cy] = projection.translate();
  const path = geoPath(projection, ctx);
  const disc = () => { ctx.beginPath(); ctx.arc(cx, cy, radius, 0, 2 * Math.PI); };
  ctx.clearRect(0, 0, cx * 2, cy * 2);

  const air = ctx.createRadialGradient(cx, cy, radius * 0.98, cx, cy, radius + 26);
  air.addColorStop(0, "#6aaeff70");
  air.addColorStop(1, "#6aaeff00");
  ctx.fillStyle = air;
  ctx.beginPath(); ctx.arc(cx, cy, radius + 26, 0, 2 * Math.PI); ctx.fill();

  disc(); ctx.fillStyle = "#14385c"; ctx.fill();
  ctx.beginPath(); path(GRID); ctx.strokeStyle = "#ffffff12"; ctx.lineWidth = 1; ctx.stroke();

  // Only what can be on screen: within sight, and within the canvas once zoomed in.
  const sight = Math.asin(Math.min(1, Math.hypot(cx, cy) / radius));
  const near = lands.filter((l) => geoDistance([view.lon, view.lat], l.cap.at) < sight + l.cap.radius);
  const fillOf = ({ iso3 }: Land) => (fills ? (fills.get(iso3) ?? OUTSIDE) : countryOf(iso3) ? COLORS[colors.get(iso3)!] : NO_PAGE);
  for (const [color, members] of Map.groupBy(near, fillOf)) {
    ctx.beginPath();
    for (const l of members) path(coarse ? l.coarse : l.shape);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = BORDER; ctx.lineWidth = 0.8; ctx.stroke();
  }
  const told = lit !== shown && near.find((l) => l.iso3 === lit);
  if (told) {
    ctx.beginPath(); path(told.shape);
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.lineJoin = "round"; ctx.stroke();
  }
  const chosen = near.find((l) => l.iso3 === shown);
  if (chosen) {
    ctx.beginPath(); path(chosen.shape);
    ctx.fillStyle = "#ffffff40"; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.lineJoin = "round"; ctx.stroke();
  }

  // Light from the upper left. It fades as you come closer, where the ground looks flat.
  const strength = Math.min(1, 1.6 / view.zoom);
  const light = ctx.createRadialGradient(cx - radius * 0.35, cy - radius * 0.4, radius * 0.1, cx, cy, radius);
  light.addColorStop(0, `rgb(255 255 255 / ${0.14 * strength})`);
  light.addColorStop(0.45, "rgb(255 255 255 / 0)");
  light.addColorStop(0.75, `rgb(4 12 24 / ${0.18 * strength})`);
  light.addColorStop(1, `rgb(4 12 24 / ${0.62 * strength})`);
  disc(); ctx.fillStyle = light; ctx.fill();

  const named = fills ? near.filter((l) => fills.has(l.iso3) || l.iso3 === shown || l.iso3 === lit) : near;
  for (const l of named) {
    if (l.size * radius >= TINY || geoDistance([view.lon, view.lat], l.middle) > EDGE) continue;
    const [x, y] = projection(l.middle)!;
    ctx.beginPath(); ctx.arc(x, y, l.iso3 === shown || l.iso3 === lit ? 5 : view.zoom < 3 && !fills ? 1.75 : 3, 0, 2 * Math.PI);
    ctx.fillStyle = fills?.get(l.iso3) ?? INK; ctx.fill();
    ctx.strokeStyle = BORDER; ctx.lineWidth = 1; ctx.stroke();
  }

  ctx.font = '700 13px "Nunito Variable", system-ui, sans-serif';
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
  const nameOf = (l: Land) => countryOf(l.iso3)?.name ?? l.name;
  for (const n of placeNames(named, view, projection, (t) => ctx.measureText(t).width, nameOf)) {
    const iso2 = countryOf(n.iso3)?.iso2;
    const flag = iso2 && flagImage(iso2, redraw);
    if (flag) ctx.drawImage(flag, n.x - 10, n.y - 16, 20, 15);
    ctx.strokeStyle = "#0a1420d9"; ctx.lineWidth = 3; ctx.strokeText(n.text, n.x, n.y + 8);
    ctx.fillStyle = INK; ctx.fillText(n.text, n.x, n.y + 8);
  }
}
