import { type KeyboardEvent, type MouseEvent, type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { useLands } from "../../globe/useLands";
import { landAt, projectionOf, turn, type View, zoomBy } from "../../globe/view";
import { MinusIcon, PlusIcon } from "../../icons";
import type { Terrain } from "../places/terrain";
import { CLOSEST, drawMap, fit, place, type Placed, type Point, type Spot, spotAt, type Style } from "./draw";

const CLICK = 5; // px a press may move and still be a click

const NOWHERE: View = { lon: 0, lat: 0, zoom: 1 };

type Props = {
  iso3: string;
  /** What the map shows, for screen readers. */
  label: string;
  spots: Spot[];
  chosen: Spot | null;
  onChoose: (s: Spot | null) => void;
  describe: (kind: Style, point: Point) => { name: string; text: string };
  terrain?: Terrain[];
  /** Writes the names of places and of the countries around. */
  named?: boolean;
  /** Given when the countries around can be opened. */
  onLand?: (iso3: string) => void;
};

/** One country from above, with a mark for each place. Drag to move, scroll or pinch to zoom. */
export function LandMap({ iso3, label, spots, chosen, onChoose, describe, terrain, named, onLand }: Props) {
  const { data, isError } = useLands();
  const land = data?.lands.find((l) => l.iso3 === iso3);
  const [moved, setMoved] = useState<View | null>(null); // null: the whole country
  const [pointed, setPointed] = useState<Placed | null>(null);
  const [over, setOver] = useState<{ iso3: string; name: string } | null>(null); // a country around it
  const [awake, setAwake] = useState(false); // the wheel scrolls the page until the map is clicked
  const [size, setSize] = useState({ width: 0, height: 0 });
  const canvas = useRef<HTMLCanvasElement>(null);
  const placed = useRef<Placed[]>([]);
  const radius = Math.max(1, Math.min(size.width, size.height) / 2);
  const start = useMemo(() => (land && size.width ? fit(land, size.width, size.height) : NOWHERE), [land, size]);
  const view = moved ?? start;
  const now = useRef({ start, radius, awake });
  now.current = { start, radius, awake };
  const setView = (to: (v: View) => View) => setMoved((v) => to(v ?? now.current.start));
  // A place picked from the list below may be out of view.
  useEffect(() => {
    if (chosen && size.width && !placed.current.some((p) => p.point === chosen.point && p.x > 0 && p.y > 0 && p.x < size.width && p.y < size.height)) {
      setView((v) => ({ ...v, lon: chosen.point[1], lat: chosen.point[0] }));
    }
  }, [chosen]);

  useEffect(() => {
    const c = canvas.current!;
    const measure = () => setSize({ width: c.clientWidth, height: c.clientHeight });
    measure();
    const resized = globalThis.ResizeObserver && new ResizeObserver(measure);
    resized?.observe(c);
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !now.current.awake) return;
      e.preventDefault();
      const r = c.getBoundingClientRect();
      const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 16 : 1) * (e.ctrlKey ? 0.01 : 0.0016));
      setView((v) => zoomBy(v, factor, e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2, now.current.radius * v.zoom, CLOSEST));
    };
    c.addEventListener("wheel", onWheel, { passive: false });
    return () => { resized?.disconnect(); c.removeEventListener("wheel", onWheel); };
  }, []);

  useEffect(() => {
    const c = canvas.current!;
    if (!data || !size.width) return;
    const frame = requestAnimationFrame(() => {
      const projection = projectionOf(view, radius, size.width, size.height);
      placed.current = place(spots, view, projection, size.width, size.height);
      const ctx = c.getContext("2d");
      if (!ctx) return;
      const sharp = Math.min(window.devicePixelRatio || 1, 2);
      const [w, h] = [Math.round(size.width * sharp), Math.round(size.height * sharp)];
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
      drawMap(ctx, { lands: data.lands, iso3, view, projection, placed: placed.current, chosen: chosen?.point ?? null, sharp, terrain, named });
    });
    return () => cancelAnimationFrame(frame);
  }, [data, spots, view, size, chosen, iso3, terrain, named]);

  const under = (e: MouseEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return spotAt(placed.current, e.clientX - r.left, e.clientY - r.top);
  };
  const landUnder = (e: MouseEvent) => {
    if (!onLand || !data || !size.width) return null;
    const r = canvas.current!.getBoundingClientRect();
    const found = landAt(data.lands, projectionOf(view, radius, size.width, size.height), e.clientX - r.left, e.clientY - r.top);
    return found && found.iso3 !== iso3 ? found : null;
  };
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const press = useRef({ x: 0, y: 0, moved: false });
  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    canvas.current!.setPointerCapture?.(e.pointerId);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    press.current = { x: e.clientX, y: e.clientY, moved: fingers.current.size > 1 };
    setAwake(true);
  };
  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const last = fingers.current.get(e.pointerId);
    if (!last) {
      const spot = e.pointerType === "mouse" ? under(e) : null;
      setPointed(spot);
      setOver(spot || e.pointerType !== "mouse" ? null : landUnder(e));
      return;
    }
    const p = press.current;
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < CLICK) return;
    p.moved = true;
    setPointed(null);
    const count = fingers.current.size;
    const other = count === 2 ? [...fingers.current].find(([id]) => id !== e.pointerId)![1] : null;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [dx, dy] = [(e.clientX - last.x) / count, (e.clientY - last.y) / count];
    const r = canvas.current!.getBoundingClientRect();
    const apart = (q: { x: number; y: number }) => Math.max(1, Math.hypot(q.x - other!.x, q.y - other!.y));
    const factor = other ? apart({ x: e.clientX, y: e.clientY }) / apart(last) : 1;
    const [mx, my] = other ? [(e.clientX + other.x) / 2 - r.left - r.width / 2, (e.clientY + other.y) / 2 - r.top - r.height / 2] : [0, 0];
    setView((v) => zoomBy(turn(v, dx, dy, radius * v.zoom), factor, mx, my, radius * v.zoom, CLOSEST));
  };
  const onPointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (fingers.current.delete(e.pointerId) && !press.current.moved) {
      const spot = under(e);
      const land = spot ? null : landUnder(e);
      if (land) onLand!(land.iso3);
      else onChoose(spot);
    }
  };
  const zoom = (factor: number) => setView((v) => zoomBy(v, factor, 0, 0, radius * v.zoom, CLOSEST));
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    if (step) setView((v) => turn(v, step[0], step[1], radius * v.zoom));
    else if (e.key === "+" || e.key === "=") zoom(1.6);
    else if (e.key === "-") zoom(1 / 1.6);
    else return;
    e.preventDefault();
  };

  const told = pointed ?? chosen;
  const words = told && describe(told.kind, told.point);
  return (
    <div className="resource-map">
      <canvas
        ref={canvas} tabIndex={0} role="application" data-pointing={!!pointed || !!over}
        aria-label={`${label}. Arrow keys move it, plus and minus zoom.`}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
        onPointerCancel={(e) => { fingers.current.delete(e.pointerId); }}
        onPointerLeave={() => { setPointed(null); setOver(null); setAwake(false); }} onKeyDown={onKeyDown}
      />
      <p className="resource-caption" role="status">
        {isError ? "The map could not be loaded." : !data ? "Loading the map"
          : data && !land ? "This place is too small for the map."
          : over && !pointed ? <><strong>{over.name}</strong> <span>Click to open</span></>
          : words ? <><strong>{words.name}</strong> <span>{words.text}</span></> : <><span className="by-mouse">Point at a mark to see what it is. Click the map, then scroll to zoom.</span><span className="by-touch">Tap a mark to see what it is.</span></>}
      </p>
      <div className="atlas-zoom">
        <button aria-label="Zoom in" onClick={() => zoom(1.6)}><PlusIcon /></button>
        <button aria-label="Zoom out" onClick={() => zoom(1 / 1.6)}><MinusIcon /></button>
      </div>
      {moved && <button className="resource-reset" onClick={() => setMoved(null)}>Whole country</button>}
    </div>
  );
}
