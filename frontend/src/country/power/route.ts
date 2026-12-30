import type { Link, NodeId } from "./model";

export type Box = { left: number; top: number; width: number; height: number };
export type Boxes = Partial<Record<NodeId, Box>>;
/** `wide`: there is room for the label on one line. */
export type Line = Link & { d: string; x: number; y: number; wide: boolean };

const SIDES: NodeId[] = ["parliament", "courts"];
const RADIUS = 10;

/** A path through these points with rounded corners. */
export function path(points: [number, number][]): string {
  return points
    .map(([x, y], i) => {
      if (i === 0) return `M${x} ${y}`;
      const next = points[i + 1];
      if (!next) return `L${x} ${y}`;
      const [px, py] = points[i - 1];
      const back = Math.hypot(px - x, py - y) || 1, on = Math.hypot(next[0] - x, next[1] - y) || 1;
      const r = Math.min(RADIUS, back / 2, on / 2);
      return `L${x + ((px - x) / back) * r} ${y + ((py - y) / back) * r}Q${x} ${y} ${x + ((next[0] - x) / on) * r} ${y + ((next[1] - y) / on) * r}`;
    })
    .join("");
}

/** Where each line runs: parliament on the left, leaders in the middle, courts on the right, voters below. */
export function route(links: Link[], boxes: Boxes): Line[] {
  const seen = new Map<string, number>();
  const pair = (l: Link) => [l.from, l.to].sort().join();
  const lines: Line[] = [];
  const center = (Object.keys(boxes) as NodeId[]).filter((id) => !SIDES.includes(id) && id !== "voters").map((id) => boxes[id]!);
  const under = Math.max(0, ...center.map((b) => b.top + b.height)); // the end of the leaders' column
  for (const link of links) {
    const a = boxes[link.from], b = boxes[link.to];
    if (!a || !b) continue;
    const nth = seen.get(pair(link)) ?? 0;
    seen.set(pair(link), nth + 1);
    const of = links.filter((l) => pair(l) === pair(link)).length;
    const fromSide = SIDES.includes(link.from), toSide = SIDES.includes(link.to);
    const put = (points: [number, number][], x: number, y: number, wide = false) => lines.push({ ...link, d: path(points), x, y, wide: wide || (fromSide && toSide) });
    const right = (box: Box) => box.left + box.width, bottom = (box: Box) => box.top + box.height, mid = (box: Box) => box.left + box.width / 2;

    /** Where a line at this height leaves a side: straight from its edge, or from under it when it ends higher up. */
    const leave = (side: Box, y: number, onLeft: boolean, slot: number): [number, number][] => {
      if (y < bottom(side) - 12) return [[onLeft ? right(side) : side.left, y]];
      const x = side.left + side.width * (onLeft ? 0.88 - 0.14 * slot : 0.12 + 0.14 * slot);
      return [[x, bottom(side)], [x, y]];
    };

    if (fromSide && toSide) {
      // Under the leaders, from one side to the other.
      const y = under + 32 + 30 * nth;
      const forward = a.left < b.left;
      put([...leave(a, y, forward, nth), ...leave(b, y, !forward, nth).reverse()], (forward ? right(a) + b.left : a.left + right(b)) / 2, y);
    } else if (link.from === "above" && toSide) {
      const y = a.top + a.height / 2, x = mid(b);
      put([[x < a.left ? a.left : right(a), y], [x, y], [x, b.top]], x, (y + b.top) / 2);
    } else if (fromSide || toSide) {
      const side = fromSide ? a : b, other = fromSide ? b : a;
      if (link.from === "voters") {
        put([[mid(b), a.top], [mid(b), bottom(b)]], mid(b), a.top - 28);
        continue;
      }
      const y = other.top + (other.height * (nth + 1)) / (of + 1);
      const left = side.left < other.left;
      const inner = left ? right(side) : side.left, outer = left ? other.left : right(other);
      const run: [number, number][] = [...leave(side, y, left, 2), [outer, y]];
      put(fromSide ? run : run.reverse(), (inner + outer) / 2, y);
    } else if (link.from === "voters") {
      // Up the gutter beside the leaders, then in. To the body above them, on the other side.
      const up = link.to === "above", x = up ? right(b) + 22 : b.left - 22;
      const y = b.top + b.height * (up ? 0.5 : 0.86);
      put([[x, a.top], [x, y], [up ? right(b) : b.left, y]], x, a.top - 28);
    } else {
      const x = link.from === "above" ? mid(b) : link.to === "deputy" ? b.left + b.width / 2 : b.left + b.width * 0.2;
      put([[x, bottom(a)], [x, b.top]], x, bottom(a) + (link.to === "deputy" ? (b.top - bottom(a)) / 2 : Math.min(20, (b.top - bottom(a)) / 2)), true);
    }
  }
  return lines;
}
