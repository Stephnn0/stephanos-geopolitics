import { type CSSProperties, memo, useLayoutEffect, useRef, useState } from "react";
import { MinusIcon, PlusIcon } from "../icons";
import { COLORS, type LoadedMap, type Shape } from "./atlas";

export type Chosen = { name: string | null; ruler: string | null; line: string | null };

type Props = { map: LoadedMap; viewBox: number[]; chosen: Chosen | null; onChoose: (c: Chosen) => void };

const ZOOMS = [1, 2, 4, 7];
const small = () => globalThis.matchMedia?.("(max-width: 767px)").matches ?? false;

export const describe = (s: { name: string | null; ruler: string | null }) =>
  !s.name ? "Not named in the source" : s.ruler && s.ruler !== s.name ? `${s.name}, ruled by ${s.ruler}` : s.name;

/** Scrolls natively when zoomed, so a finger or trackpad pans it; a mouse can also drag it. */
export function WorldMap({ map, viewBox, chosen, onChoose }: Props) {
  const [zoom, setZoom] = useState(() => (small() ? 1 : 0));
  const [pointed, setPointed] = useState<string | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const center = useRef({ x: 0.52, y: 0.4 }); // the Mediterranean to India, where most early states are
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  useLayoutEffect(() => {
    const f = frame.current!;
    f.scrollTo?.(center.current.x * f.scrollWidth - f.clientWidth / 2, center.current.y * f.scrollHeight - f.clientHeight / 2);
  }, [zoom]);

  const change = (step: number) => {
    const f = frame.current!;
    if (f.scrollWidth) {
      center.current = {
        x: (f.scrollLeft + f.clientWidth / 2) / f.scrollWidth,
        y: (f.scrollTop + f.clientHeight / 2) / f.scrollHeight,
      };
    }
    setZoom(zoom + step);
  };

  const isChosen = (s: { power: number | null; ruler: string | null }) =>
    !!chosen?.ruler && (chosen.line ? s.power !== null && map.powers[s.power].line === chosen.line : s.ruler === chosen.ruler);
  const choose = (i: number) => {
    if (drag.current?.moved) return;
    const s = map.shapes[i];
    onChoose({ name: s.name, ruler: s.ruler, line: s.power === null ? null : map.powers[s.power].line });
  };

  return (
    <div className="atlas">
      <div
        className="atlas-frame" ref={frame} data-zoomed={zoom > 0}
        onPointerDown={(e) => { drag.current = e.pointerType === "mouse" ? { x: e.clientX, y: e.clientY, moved: false } : null; }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !(e.buttons & 1)) return;
          if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
          frame.current!.scrollBy(d.x - e.clientX, d.y - e.clientY);
          drag.current = { x: e.clientX, y: e.clientY, moved: true };
        }}
      >
        <div className="atlas-sheet" style={{ width: `${ZOOMS[zoom] * 100}%` }}>
          <svg
            viewBox={viewBox.join(" ")} role="img" aria-label={`World map, ${map.label}. ${map.title}`}
            data-dim={map.shapes.some(isChosen)} onPointerLeave={() => setPointed(null)}
          >
            {map.shapes.map((s, i) => (
              <Territory key={`${map.id} ${i}`} shape={s} index={i} color={s.power === null ? null : map.powers[s.power].color}
                chosen={isChosen(s)} onPoint={setPointed} onChoose={choose} />
            ))}
          </svg>
          <Labels map={map} zoom={zoom} />
        </div>
      </div>
      <p className="atlas-caption" aria-hidden="true">{pointed ?? map.label}</p>
      <div className="atlas-zoom">
        <button aria-label="Zoom in" disabled={zoom === ZOOMS.length - 1} onClick={() => change(1)}><PlusIcon /></button>
        <button aria-label="Zoom out" disabled={zoom === 0} onClick={() => change(-1)}><MinusIcon /></button>
      </div>
    </div>
  );
}

type TerritoryProps = {
  shape: Shape; index: number; color: number | null; chosen: boolean;
  onPoint: (text: string) => void; onChoose: (index: number) => void;
};

/** Memoized on what it looks like: pointing at one of 1,300 shapes must not redraw the rest. */
const Territory = memo(
  ({ shape, index, color, chosen, onPoint, onChoose }: TerritoryProps) => (
    <path
      d={shape.d} style={color === null ? undefined : ({ "--fill": COLORS[color] } as CSSProperties)}
      className={`${shape.name ? "named" : "unnamed"}${chosen ? " chosen" : ""}`}
      onPointerEnter={() => onPoint(describe(shape))} onClick={() => onChoose(index)}
    />
  ),
  // A new map brings new shape objects, so a kept shape always has current handlers.
  (a, b) => a.shape === b.shape && a.chosen === b.chosen && a.color === b.color,
);

/** Names of the leading powers, biggest first, leaving out any that would overlap one already placed. */
function Labels({ map, zoom }: { map: LoadedMap; zoom: number }) {
  const list = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const placed: DOMRect[] = [];
      for (const el of list.current?.children ?? []) {
        const r = el.getBoundingClientRect();
        const clear = placed.every((p) => r.right < p.left || r.left > p.right || r.bottom < p.top || r.top > p.bottom);
        (el as HTMLElement).style.visibility = clear ? "" : "hidden";
        if (clear) placed.push(r);
      }
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [map, zoom]);
  return (
    <ul className="atlas-labels" aria-hidden="true" ref={list}>
      {map.powers.map((p) => <li key={p.name} style={{ left: `${p.at[0]}%`, top: `${p.at[1]}%` }}>{p.name}</li>)}
    </ul>
  );
}
