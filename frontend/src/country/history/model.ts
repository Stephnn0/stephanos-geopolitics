/** Where events stand on a line of years, and which names fit beside them. */
import type { HistoryEvent, HistoryKind } from "../../api";
import { fullDay } from "../../format";

export const KINDS: { key: HistoryKind; label: string; color: string }[] = [
  { key: "founding", label: "Founding", color: "#3987e5" },
  { key: "war", label: "Wars and battles", color: "#d95926" },
  { key: "change", label: "Revolts and change", color: "#199e70" },
  { key: "treaty", label: "Treaties", color: "#c98500" },
  { key: "attack", label: "Attacks and killings", color: "#d55181" },
  { key: "disaster", label: "Disasters", color: "#9085e9" },
];

export type Range = { from: number; to: number };
const CLOSEST = 2; // years

/** 1914-07-28 as 1914.57. */
export function yearOf(date: string): number {
  const [year, month = 1, day = 1] = date.split("-").map(Number);
  return year + (month - 1) / 12 + (day - 1) / 365;
}

export const written = (date: string) => (date.length > 4 ? fullDay(date) : String(+date));
export const when = ({ start, end }: HistoryEvent) => (end ? `${written(start)} to ${written(end)}` : written(start));

/** All of it, with a little room at both ends. */
export function whole(events: HistoryEvent[]): Range {
  const from = Math.min(...events.map((e) => yearOf(e.start)));
  const to = Math.max(...events.map((e) => yearOf(e.end ?? e.start)));
  const room = Math.max(1, (to - from) * 0.03);
  return { from: from - room, to: to + room };
}

/** Where most events are, the last founding too: a few very old ones would push all others into a corner. */
export function crowded(events: HistoryEvent[]): Range {
  const all = whole(events);
  const starts = events.map((e) => yearOf(e.start)).sort((a, b) => a - b);
  const founded = events.filter((e) => e.kind === "founding").map((e) => yearOf(e.start));
  const from = Math.min(starts[Math.floor(starts.length * 0.15)], Math.max(...founded, -Infinity) > 0 ? Math.max(...founded) : Infinity);
  return all.to - from < 0.6 * (all.to - all.from) ? { from: from - (all.to - from) * 0.03, to: all.to } : all;
}

const within = ({ from, to }: Range, all: Range): Range => {
  const width = Math.min(to - from, all.to - all.from);
  const start = Math.min(Math.max(from, all.from), all.to - width);
  return { from: start, to: start + width };
};

/** Zooms around a share of the width, 0 at the left. */
export function zoomed({ from, to }: Range, factor: number, share: number, all: Range): Range {
  const width = Math.max(CLOSEST, (to - from) / factor);
  const fixed = from + share * (to - from);
  return within({ from: fixed - share * width, to: fixed + (1 - share) * width }, all);
}

export const moved = ({ from, to }: Range, years: number, all: Range): Range => within({ from: from + years, to: to + years }, all);

/** Round years to write under the line. */
export function ticks({ from, to }: Range, most = 7): number[] {
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((s) => (to - from) / s <= most) ?? 1000;
  const first = Math.ceil(from / step) * step;
  return Array.from({ length: Math.floor((to - first) / step) + 1 }, (_, i) => first + i * step);
}

const LETTER = 6.9; // px, about
const GAP = 8;

/** The events of one kind whose names fit, the best known first, and how far left of its dot each name starts. */
export function named(events: HistoryEvent[], { from, to }: Range, width: number): Map<HistoryEvent, number> {
  const x = (e: HistoryEvent) => ((yearOf(e.start) - from) / (to - from)) * width;
  const dots = events.map((e) => ({ e, x: x(e) })).filter((d) => d.x >= 0 && d.x <= width);
  const fits = new Map<HistoryEvent, number>();
  const taken: [number, number][] = [];
  for (const d of [...dots].sort((a, b) => b.e.fame - a.e.fame)) {
    const long = d.e.name.length * LETTER;
    const left = Math.max(2, Math.min(d.x - 6, width - long - 2));
    const right = left + long;
    if (right > width || taken.some(([a, b]) => left < b + GAP && right > a - GAP)) continue;
    taken.push([left, right]);
    fits.set(d.e, d.x - left);
  }
  return fits;
}
