import { type KeyboardEvent, type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import type { HistoryEvent, HistoryKind } from "../../api";
import { MinusIcon, NextIcon, PlusIcon, BackIcon } from "../../icons";
import { Loading } from "../../panels/Loading";
import { SourceLink } from "../../panels/SourceLink";
import { useTimeline } from "../../queries";
import { crowded, KINDS, moved, named, type Range, ticks, when, whole, yearOf, zoomed } from "./model";

/** The history of a country on a line: one row for each kind of event. */
export function Timeline({ iso3 }: { iso3: string }) {
  const { data, isPending } = useTimeline(iso3);
  if (!data) return isPending ? <Loading label="Loading history" rows={6} /> : <p className="muted">The history could not be loaded.</p>;
  if (data.length === 0) return <p className="muted">No dated events are stored for this place.</p>;
  return <Line key={iso3} events={data} />;
}

const CLICK = 5; // px a press may move and still be a click

function Line({ events }: { events: HistoryEvent[] }) {
  const [hidden, setHidden] = useState<HistoryKind[]>([]);
  const all = useMemo(() => whole(events), [events]);
  const [range, setRange] = useState<Range>(() => crowded(events));
  const [chosen, setChosen] = useState<HistoryEvent>(() => events.reduce((a, b) => (b.fame > a.fame ? b : a)));
  const [width, setWidth] = useState(0);
  const [awake, setAwake] = useState(false); // the wheel scrolls the page until the line is clicked
  const track = useRef<HTMLDivElement>(null);
  const live = useRef({ all, awake });
  live.current = { all, awake };
  const present = KINDS.filter((k) => events.some((e) => e.kind === k.key));
  const rows = present.filter((k) => !hidden.includes(k.key));
  const shown = events.filter((e) => !hidden.includes(e.kind));
  const at = (year: number) => (100 * (year - range.from)) / (range.to - range.from);
  const isWhole = range.from <= all.from && range.to >= all.to;

  useEffect(() => {
    const el = track.current!;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const resized = globalThis.ResizeObserver && new ResizeObserver(measure);
    resized?.observe(el);
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !live.current.awake) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const share = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) setRange((v) => moved(v, (e.deltaX / r.width) * (v.to - v.from), live.current.all));
      else setRange((v) => zoomed(v, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), share, live.current.all));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => { resized?.disconnect(); el.removeEventListener("wheel", onWheel); };
  }, []);

  /** Moves the line only when the event is out of view. */
  const choose = (e: HistoryEvent) => {
    setChosen(e);
    const year = yearOf(e.start);
    if (year < range.from || year > range.to) setRange(moved(range, year - (range.from + range.to) / 2, all));
  };
  const step = (by: number) => {
    const next = shown[shown.indexOf(chosen) + by];
    if (next) choose(next);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") step(1);
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "+" || e.key === "=") setRange(zoomed(range, 1.6, 0.5, all));
    else if (e.key === "-") setRange(zoomed(range, 1 / 1.6, 0.5, all));
    else return;
    e.preventDefault();
  };
  const press = useRef<{ x: number; start: number; moved: boolean } | null>(null);
  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    press.current = { x: e.clientX, start: e.clientX, moved: false };
    setAwake(true);
  };
  const onPointerMove = (e: PointerEvent) => {
    const p = press.current;
    if (!p || !width) return;
    if (!p.moved && Math.abs(e.clientX - p.start) < CLICK) return;
    if (!p.moved) track.current!.setPointerCapture?.(e.pointerId); // only now, or a dot would never get its click
    p.moved = true;
    const by = e.clientX - p.x;
    p.x = e.clientX;
    setRange((v) => moved(v, (-by / width) * (v.to - v.from), all));
  };
  const place = shown.indexOf(chosen);
  const kind = KINDS.find((k) => k.key === chosen.kind)!;

  return (
    <section className="chronicle" aria-label="Timeline">
      <ul className="switches" aria-label="Kinds of event">
        {present.map((k) => (
          <li key={k.key}>
            <button aria-pressed={!hidden.includes(k.key)} onClick={() => setHidden(hidden.includes(k.key) ? hidden.filter((h) => h !== k.key) : [...hidden, k.key])}>
              <i style={{ background: k.color }} /> {k.label}
            </button>
          </li>
        ))}
      </ul>
      <article className="chronicle-event" aria-live="polite">
        <button aria-label="Earlier event" disabled={place <= 0} onClick={() => step(-1)}><BackIcon /></button>
        <div>
          <small><i style={{ background: kind.color }} /> {kind.label} · <time>{when(chosen)}</time></small>
          <h4>{chosen.name}</h4>
          {chosen.about && <p>{chosen.about}</p>}
        </div>
        <button aria-label="Later event" disabled={place < 0 || place === shown.length - 1} onClick={() => step(1)}><NextIcon /></button>
      </article>
      <div className="chronicle-frame">
        <div
          ref={track} className="chronicle-track" role="group" tabIndex={0} aria-label="Events by year. Left and right arrows go from event to event, plus and minus zoom."
          onKeyDown={onKeyDown} onPointerDown={onPointerDown} onPointerMove={onPointerMove}
          onPointerUp={() => { press.current = null; }} onPointerCancel={() => { press.current = null; }} onPointerLeave={() => setAwake(false)}
        >
          {ticks(range, width && width < 500 ? 4 : 7).map((y) => <span key={y} className="tick" style={{ left: `${at(y)}%` }}>{y}</span>)}
          {rows.map((k) => {
            const own = events.filter((e) => e.kind === k.key);
            const fits = named(own, range, width);
            return (
              <div key={k.key} className="lane">
                {own.map((e) => {
                  const [start, end] = [at(yearOf(e.start)), at(yearOf(e.end ?? e.start))];
                  if (end < 0 || start > 100) return null;
                  const size = 9 + Math.min(11, e.fame / 14);
                  return (
                    <button
                      key={e.name + e.start} tabIndex={-1} data-chosen={e === chosen} title={`${e.name}, ${when(e)}`} aria-label={`${e.name}, ${when(e)}`}
                      style={{ left: `${start}%`, width: `${end - start}%`, color: k.color }} onClick={() => choose(e)}
                    >
                      {e.end && <s />}
                      <i style={{ width: size, height: size }} />
                      {fits.has(e) && <span style={{ left: -fits.get(e)! }}>{e.name}</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
        <div className="chronicle-zoom">
          <button aria-label="Zoom in" onClick={() => setRange(zoomed(range, 1.6, 0.5, all))}><PlusIcon /></button>
          <button aria-label="Zoom out" disabled={isWhole} onClick={() => setRange(zoomed(range, 1 / 1.6, 0.5, all))}><MinusIcon /></button>
          {!isWhole && <button className="text-link" onClick={() => setRange(all)}>All years</button>}
        </div>
      </div>
      <details>
        <summary>Show as list</summary>
        <ol className="chronicle-list">
          {shown.map((e) => <li key={e.name + e.start}><button onClick={() => choose(e)}><time>{when(e)}</time> {e.name}</button></li>)}
        </ol>
      </details>
      <p className="muted note">
        Events from <SourceLink url="https://www.wikidata.org/">Wikidata</SourceLink>; a larger dot is described in more languages, which is not
        the same as mattering more there. Founding dates from the CIA World Factbook.
      </p>
    </section>
  );
}
