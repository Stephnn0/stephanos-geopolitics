import { useQuery } from "@tanstack/react-query";
import { type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import type { CountryScore } from "../api";
import { Flag } from "../flags";
import { MinusIcon, PlusIcon } from "../icons";
import { CountrySearch } from "../panels/CountrySearch";
import { useAbout, useLeaders } from "../queries";
import { useTracker } from "../state";
import { COLORS, draw } from "./draw";
import { glance } from "./glance";
import { type Land, paint, readLands, type Source } from "./shapes";
import { flight, landAt, projectionOf, turn, type View, viewOf, zoomBy, ZOOM } from "./view";

const START: View = { lon: 15, lat: 22, zoom: 1 };
/** Kept outside the component, so coming back from a country finds the globe as it was. */
let view = START;
let lastShown: string | null = null;
export const forgetView = () => { view = START; lastShown = null; };

const REST = 200; // ms on one country before its leaders are asked for
const CLICK = 5; // px a press may move and still be a click
const still = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

async function loadLands(signal: AbortSignal): Promise<{ lands: Land[]; colors: Map<string, number> }> {
  const resp = await fetch("/countries.geojson", { signal });
  if (!resp.ok) throw new Error(`countries.geojson: HTTP ${resp.status}`);
  const lands = readLands((await resp.json()) as Source);
  return { lands: lands.sort((a, b) => b.size - a.size), colors: paint(lands, COLORS.length) };
}

/** A globe to turn, zoom and point at. `children` stands down its right side. */
export function Globe({ countries, children }: { countries: CountryScore[]; children?: ReactNode }) {
  const { openPage } = useTracker();
  const { data, isError, refetch } = useQuery({ queryKey: ["globe"], queryFn: ({ signal }) => loadLands(signal), staleTime: Infinity });
  const [shown, setShown] = useState(lastShown);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef(0); // the drawing waiting for the next frame
  const settled = useRef<ReturnType<typeof setTimeout>>(undefined); // set while the globe is turning
  const motion = useRef(0); // the flight or glide under way
  const byCode = useMemo(() => new Map(countries.map((c) => [c.iso3, c])), [countries]);

  const box = () => {
    const { clientWidth: width, clientHeight: height } = canvas.current!;
    return { width, height, radius: Math.max(1, Math.min(width, height) / 2 - 24) };
  };
  const project = () => { const b = box(); return projectionOf(view, b.radius, b.width, b.height); };

  // Always the latest render's data, also for a frame asked for earlier.
  const paintNow = useRef(() => {});
  paintNow.current = () => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || !data) return;
    const { width, height } = box();
    const sharp = Math.min(window.devicePixelRatio || 1, 2);
    if (c.width !== Math.round(width * sharp) || c.height !== Math.round(height * sharp)) {
      c.width = Math.round(width * sharp);
      c.height = Math.round(height * sharp);
    }
    ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
    draw(ctx, { ...data, view, projection: project(), shown, countryOf: (iso3) => byCode.get(iso3), redraw, moving: settled.current !== undefined });
  };
  const redraw = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => paintNow.current());
  };
  const move = (to: View) => {
    view = to;
    clearTimeout(settled.current);
    settled.current = setTimeout(() => { settled.current = undefined; redraw(); }, 120);
    redraw();
  };
  const stop = () => cancelAnimationFrame(motion.current);
  const animate = (step: (ms: number) => boolean) => {
    stop();
    const began = performance.now();
    const tick = (now: number) => { if (step(Math.max(0, now - began))) motion.current = requestAnimationFrame(tick); };
    motion.current = requestAnimationFrame(tick);
  };
  const flyTo = (to: View) => {
    if (still()) { stop(); return move(to); }
    const from = view;
    animate((ms) => {
      const t = Math.min(1, ms / 1100);
      move(flight(from, to, t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2));
      return t < 1;
    });
  };
  const choose = (iso3: string | null) => { lastShown = iso3; setShown(iso3); };
  const open = (iso3: string) => { if (byCode.has(iso3)) openPage(iso3); };
  const pick = (iso3: string) => {
    choose(iso3);
    const land = data?.lands.find((l) => l.iso3 === iso3);
    if (land) flyTo(viewOf(land));
  };

  useEffect(redraw, [data, shown, byCode]);
  useEffect(() => {
    const c = canvas.current!;
    const resized = globalThis.ResizeObserver && new ResizeObserver(redraw);
    resized?.observe(c);
    void document.fonts?.ready.then(redraw);
    // React listens to the wheel passively, which could not stop the page from zooming.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      stop();
      const { x, y } = fromMiddle(e);
      const lines = e.deltaMode === 1 ? 16 : 1;
      move(zoomBy(view, Math.exp(-e.deltaY * lines * (e.ctrlKey ? 0.01 : 0.0016)), x, y, box().radius * view.zoom));
    };
    c.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      resized?.disconnect();
      c.removeEventListener("wheel", onWheel);
      cancelAnimationFrame(frame.current);
      clearTimeout(settled.current);
      settled.current = undefined;
      stop();
    };
  }, []);

  const fromCorner = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const fromMiddle = (e: { clientX: number; clientY: number }) => {
    const { x, y } = fromCorner(e);
    const { width, height } = box();
    return { x: x - width / 2, y: y - height / 2 };
  };
  const under = (e: { clientX: number; clientY: number }) => {
    const { x, y } = fromCorner(e);
    return data ? landAt(data.lands, project(), x, y) : null;
  };

  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const press = useRef({ x: 0, y: 0, moved: false, vx: 0, vy: 0, at: 0 });

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    stop();
    canvas.current!.setPointerCapture?.(e.pointerId);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // A second finger makes it a pinch, which never ends as a tap.
    press.current = { x: e.clientX, y: e.clientY, moved: fingers.current.size > 1, vx: 0, vy: 0, at: e.timeStamp };
  };
  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const last = fingers.current.get(e.pointerId);
    if (!last) {
      if (e.pointerType !== "mouse") return;
      const land = under(e);
      canvas.current!.style.cursor = land && byCode.has(land.iso3) ? "pointer" : "";
      if (land) choose(land.iso3); // over the sea the last card stays, so its button can be reached
      return;
    }
    const p = press.current;
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < CLICK) return;
    p.moved = true;
    canvas.current!.style.cursor = "grabbing";
    const count = fingers.current.size;
    const dx = (e.clientX - last.x) / count;
    const dy = (e.clientY - last.y) / count;
    const radius = box().radius;
    let next = turn(view, dx, dy, radius * view.zoom);
    if (count === 2) {
      const other = [...fingers.current].find(([id]) => id !== e.pointerId)![1];
      const apart = (q: { x: number; y: number }) => Math.max(1, Math.hypot(q.x - other.x, q.y - other.y));
      const now = { x: e.clientX, y: e.clientY };
      const mid = fromMiddle({ clientX: (now.x + other.x) / 2, clientY: (now.y + other.y) / 2 });
      next = zoomBy(next, apart(now) / apart(last), mid.x, mid.y, radius * view.zoom);
    }
    const passed = Math.max(1, e.timeStamp - p.at);
    p.vx = 0.6 * (dx / passed) + 0.4 * p.vx;
    p.vy = 0.6 * (dy / passed) + 0.4 * p.vy;
    p.at = e.timeStamp;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    move(next);
  };
  const onPointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!fingers.current.delete(e.pointerId)) return;
    canvas.current!.style.cursor = "";
    const { moved, vx, vy, at } = press.current;
    if (!moved) {
      const land = under(e);
      if (!land) return choose(null);
      // A mouse has already seen the card by pointing. A finger sees it first, then opens.
      if (e.pointerType === "mouse" || land.iso3 === shown) open(land.iso3);
      if (land.iso3 !== shown) choose(land.iso3);
      return;
    }
    if (fingers.current.size || e.timeStamp - at > 60 || Math.hypot(vx, vy) < 0.1 || still()) return;
    let before = 0;
    animate((ms) => { // let go while moving: it glides to a stop
      const slowed = (t: number) => 260 * (1 - Math.exp(-t / 260));
      const d = slowed(ms) - slowed(before);
      before = ms;
      move(turn(view, vx * d, vy * d, box().radius * view.zoom));
      return ms < 1500;
    });
  };
  const onPointerCancel = (e: PointerEvent) => { fingers.current.delete(e.pointerId); };

  const zoom = (factor: number) => flyTo({ ...view, zoom: Math.min(ZOOM.most, Math.max(ZOOM.least, view.zoom * factor)) });
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    if (step) {
      stop();
      move(turn(view, step[0], step[1], box().radius * view.zoom));
      const { width, height } = box();
      const land = data && landAt(data.lands, project(), width / 2, height / 2);
      if (land) choose(land.iso3);
    } else if (e.key === "+" || e.key === "=") zoom(1.6);
    else if (e.key === "-") zoom(1 / 1.6);
    else if (e.key === "Enter" && shown) open(shown);
    else if (e.key === "Escape" && shown) choose(null);
    else return;
    e.preventDefault();
  };

  const country = shown ? byCode.get(shown) : undefined;
  const name = country?.name ?? data?.lands.find((l) => l.iso3 === shown)?.name;
  return (
    <main className="globe">
      <h2 className="visually-hidden">Globe</h2>
      <canvas
        ref={canvas} tabIndex={0} role="application"
        aria-label="Globe. Arrow keys turn it, plus and minus zoom, Enter opens the country in the middle."
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} onKeyDown={onKeyDown}
      />
      <div className="globe-bar">
        <CountrySearch countries={countries} onPick={pick} />
      </div>
      {children}
      {!data && !isError && <p className="globe-message" role="status">Loading the globe</p>}
      {isError && (
        <p className="globe-message" role="alert">
          The globe could not be loaded. <button className="secondary" onClick={() => void refetch()}>Try again</button>
        </p>
      )}
      {shown && name && (
        <section className="globe-card" aria-label={name} aria-live="polite">
          <h3>{country && <Flag iso2={country.iso2} />} {name}</h3>
          {country ? (
            <>
              <Details key={shown} iso3={shown} />
              <button className="secondary" onClick={() => open(shown)}>Open {name}</button>
            </>
          ) : (
            <p className="muted">This area has no page of its own.</p>
          )}
        </section>
      )}
      <div className="atlas-zoom">
        <button aria-label="Zoom in" onClick={() => zoom(1.6)}><PlusIcon /></button>
        <button aria-label="Zoom out" onClick={() => zoom(1 / 1.6)}><MinusIcon /></button>
      </div>
    </main>
  );
}

/** Waits until the pointer rests, so that crossing a continent does not ask for everyone's leaders. */
function Details({ iso3 }: { iso3: string }) {
  const [rested, setRested] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setRested(true), REST);
    return () => clearTimeout(timer);
  }, []);
  return rested ? <Facts iso3={iso3} /> : <dl />;
}

function Facts({ iso3 }: { iso3: string }) {
  const about = useAbout(iso3);
  const leaders = useLeaders(iso3);
  const rows = glance(about.data, leaders.data?.people ?? []);
  return (
    <>
      <dl>
        {rows.map(([label, text]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      {leaders.isPending && <p className="muted">Looking up who leads it</p>}
      {leaders.isError && <p className="muted">Who leads it is unavailable right now.</p>}
    </>
  );
}
