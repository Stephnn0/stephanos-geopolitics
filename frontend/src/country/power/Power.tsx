import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import type { About, Chamber, FaceCredit, Government, Leader } from "../../api";
import { fullDay } from "../../format";
import { BallotIcon, CoinIcon, ColumnsIcon, CrownIcon, FlagIcon, GlobeIcon, PeopleIcon, PersonIcon, ScalesIcon, ShieldIcon, StarIcon } from "../../icons";
import { useFaces, useLeaders } from "../../queries";
import { Credits, Face } from "../Face";
import { allParties, due, groups, halfCircle, type Link, type Node, type NodeId, picture, type Say } from "./model";
import { partyColor } from "./parties";
import { type Boxes, type Line, route } from "./route";

const SAY: Record<Say, string> = { leads: "Holds the power", limited: "Limited power", ceremonial: "Ceremonial", shares: "" };

/** How a country is governed, drawn: who holds power, who only represents it, and who chooses whom. */
export function Power({ about }: { about: About }) {
  const { data } = useLeaders(about.iso3);
  const { data: faces } = useFaces(about.iso3);
  const system = about.system;
  const [over, setOver] = useState<NodeId | null>(null);
  const [picked, setPicked] = useState<NodeId | null>(null);
  if (!system) return null;
  const view = picture(about.iso3, system, data?.people);
  const active = over ?? picked;
  const near = new Set(view.links.filter((l) => l.from === active || l.to === active).flatMap((l) => [l.from, l.to]));
  const node = (id: NodeId, extra?: ReactNode) => {
    const found = view.nodes.find((n) => n.id === id);
    return (
      found && (
        <Part
          key={id} node={found} face={found.person ? faces?.[found.person.name] : undefined} system={system} links={view.links.filter((l) => l.to === id)} picked={picked === id}
          faded={active !== null && active !== id && !near.has(id)}
          onPick={() => setPicked(picked === id ? null : id)} onOver={(on) => setOver(on ? id : null)}
        >
          {extra}
        </Part>
      )
    );
  };
  const middle: NodeId[] = view.links.some((l) => l.from === "government" && l.to === "deputy")
    ? ["state", "governor", "government", "deputy", "cabinet"]
    : ["state", "deputy", "governor", "government", "cabinet"];
  return (
    <section className="power" aria-label="How it is governed">
      <h3>{view.name}</h3>
      <p className="power-idea">{view.idea}</p>
      <Board links={view.links} active={active} rerun={data}>
        {node("above")}
        <div className="power-middle">{middle.map((id) => node(id, (id === "cabinet" || (id === "state" && system.kind === "council")) && <Ministries ministers={view.ministers} system={system} faces={faces} />))}</div>
        {node("parliament", system.chambers.map((c) => <House key={c.name} chamber={c} iso3={about.iso3} parties={allParties(system.chambers)} only={c.name === system.parliament} />))}
        {node("courts", <>
          {system.courts.map((c) => <Court key={c.name} {...c} />)}
          {system.judges && <div className="power-chosen"><b>How judges are chosen</b><p>{system.judges}</p></div>}
        </>)}
        {node("voters")}
      </Board>
      <ul className="power-key" aria-label="Key">
        <li><i data-say="leads" /> Holds the power</li>
        <li><i data-say="shares" /> Has a part in it</li>
        <li><i data-say="ceremonial" /> Ceremonial or limited</li>
      </ul>
      <h4>Who does what</h4>
      <ul className="power-ties">
        {view.links.filter((l) => l.label).map((l) => (
          <li key={l.from + l.to + l.label} data-on={active !== null && (l.from === active || l.to === active)}>{l.text}</li>
        ))}
      </ul>
      {system.note && <p className="muted note">{system.note}</p>}
      <p className="muted note">
        The rules, not how freely they are followed. CIA World Factbook, {fullDay(about.as_of)}, with some corrected by hand.
      </p>
      <Credits faces={faces} names={data?.people.map((p) => p.name) ?? []} />
    </section>
  );
}

/** Lays the parts out and draws the lines between them. Narrow screens stack the parts and say the lines in words. */
function Board({ links, active, rerun, children }: { links: Link[]; active: NodeId | null; rerun: unknown; children: ReactNode }) {
  const board = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<Boxes>({});
  useLayoutEffect(() => {
    const el = board.current!;
    const measure = () => {
      const from = el.getBoundingClientRect();
      const found: Boxes = {};
      for (const part of el.querySelectorAll<HTMLElement>("[data-part]")) {
        const r = part.getBoundingClientRect();
        found[part.dataset.part as NodeId] = { left: r.left - from.left, top: r.top - from.top, width: r.width, height: r.height };
      }
      setBoxes(getComputedStyle(el).getPropertyValue("--lines").trim() === "1" ? found : {});
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    for (const part of el.querySelectorAll("[data-part]")) watch.observe(part);
    return () => watch.disconnect();
  }, [links.length, rerun]);
  const lines: Line[] = route(links, boxes);
  const on = (l: Link) => active !== null && (l.from === active || l.to === active);
  return (
    <div className="power-board" ref={board} data-active={active !== null}>
      {lines.length > 0 && (
        <svg className="power-lines" aria-hidden="true">
          <defs>
            <marker id="power-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">
              <path d="M0 0 8 4 0 8Z" fill="context-stroke" />
            </marker>
          </defs>
          {[...lines].sort((a, b) => +on(a) - +on(b)).map((l) => (
            <path key={l.from + l.to + l.label} d={l.d} data-on={on(l)} data-kind={kindOf(l)} markerEnd="url(#power-arrow)" />
          ))}
        </svg>
      )}
      {children}
      {lines.filter((l) => l.label).map((l) => (
        <span key={l.from + l.to + l.label} className="power-label" aria-hidden="true" data-on={on(l)} data-kind={kindOf(l)} data-wide={l.wide} style={{ left: l.x, top: l.y }}>
          {l.label}
        </span>
      ))}
    </div>
  );
}

const kindOf = (l: Link) => (l.from === "voters" ? "votes" : /dismiss|veto|strike|impeach|question|overrule|controls/.test(l.label) ? "checks" : "names");

type PartProps = { node: Node; face: FaceCredit | undefined; system: Government; links: Link[]; picked: boolean; faded: boolean; onPick: () => void; onOver: (on: boolean) => void; children?: ReactNode };

function Part({ node: { id, title, say, person, text }, face, system, links, picked, faded, onPick, onOver, children }: PartProps) {
  return (
    <article
      className="power-part" data-part={id} data-say={say} data-faded={faded} data-picked={picked}
      onPointerEnter={(e) => e.pointerType === "mouse" && onOver(true)} onPointerLeave={() => onOver(false)}
    >
      <header>
        {person && face ? <Face name={person.name} credit={face} /> : <span className="power-icon"><PartIcon id={id} system={system} /></span>}
        <div>
          <h4><button aria-pressed={picked} onClick={onPick}>{title}</button></h4>
          {person && <strong>{person.name}</strong>}
          {SAY[say] && ["state", "government", "governor", "above"].includes(id) && <small className="power-say">{SAY[say]}</small>}
        </div>
      </header>
      {text && id !== "courts" && <p>{text}</p>}
      {children}
      {links.some((l) => l.label) && <ul className="power-how">{links.filter((l) => l.label).map((l) => <li key={l.from + l.label}>{l.text}</li>)}</ul>}
    </article>
  );
}

function PartIcon({ id, system: { kind } }: { id: NodeId; system: Government }) {
  if (id === "parliament") return <ColumnsIcon />;
  if (id === "courts") return <ScalesIcon />;
  if (id === "voters") return <BallotIcon />;
  if (id === "cabinet") return <PeopleIcon />;
  if (id === "above") return kind === "party" ? <StarIcon /> : <PeopleIcon />;
  if (id === "state" && ["crown", "realm", "ruler"].includes(kind)) return <CrownIcon />;
  if (id === "state" && kind === "council") return <PeopleIcon />;
  return <PersonIcon />;
}

function House({ chamber, iso3, parties, only }: { chamber: Chamber; iso3: string; parties: string[]; only: boolean }) {
  const { name, seats, direct, indirect, appointed, elected, term, next } = chamber;
  const shown = groups(chamber);
  const { dots, r, per } = halfCircle(shown.map((g) => g.seats));
  const color = (i: number) => partyColor(iso3, shown[i].name, parties.indexOf(shown[i].name), shown[i].known);
  const chosen = [[direct, "elected by voters"], [indirect, "chosen by other bodies"], [appointed, "appointed"]] as const;
  const ways = chosen.filter(([n]) => n > 0);
  return (
    <figure className="power-house">
      <figcaption>{!only && <b>{name}</b>} <span>{seats.toLocaleString()} seats</span></figcaption>
      <svg viewBox="-1.06 -1.06 2.12 1.14" role="img" aria-label={`${name}: ${shown.map((g) => `${g.name} ${g.seats}`).join(", ")}`}>
        {dots.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={r} fill={color(d.group)} />)}
      </svg>
      <ul>
        {shown.map((g, i) => (
          <li key={g.name}><i style={{ "--party": color(i) } as CSSProperties} /> {g.name} <b>{g.seats.toLocaleString()}</b></li>
        ))}
      </ul>
      <small>
        {[
          per > 1 && `Each dot is ${per} seats`,
          ways.length === 1 ? `All ${ways[0][1]}` : ways.map(([n, how]) => `${n} ${how}`).join(", "),
          elected && `${ways.length === 1 && direct > 0 ? "last election" : "last chosen"} ${fullDay(elected)}`,
          term && `term ${term}`,
        ].filter(Boolean).join(" · ")}
      </small>
      {due(next, new Date()) && <small className="power-due">A new vote was due in {next}, so these seats may have changed.</small>}
    </figure>
  );
}

const MOST_FACES = 40;

function Court({ name, judges }: { name: string; judges: number | null }) {
  return (
    <figure className="power-court">
      <figcaption><b>{name}</b> {judges && <span>{judges} judges</span>}</figcaption>
      {judges && judges <= MOST_FACES && (
        <div className="power-judges" role="img" aria-label={`${judges} judges`}>
          {Array.from({ length: judges }, (_, i) => (
            <svg key={i} viewBox="0 0 20 24" aria-hidden="true"><circle cx="10" cy="6" r="5" /><path d="M1 24C1 16 4 13 10 13S19 16 19 24Z" /></svg>
          ))}
        </div>
      )}
    </figure>
  );
}

const PORTFOLIOS: [RegExp, string, () => ReactNode][] = [
  [/foreign|external|secretary of state$|international/i, "Foreign affairs", GlobeIcon],
  [/defen[cs]e|war\b|army/i, "Defence", ShieldIcon],
  [/financ|treasury|exchequer|econom/i, "Finance", CoinIcon],
  [/interior|home|internal/i, "Interior", FlagIcon],
];

function Ministries({ ministers, system: { departments, agencies }, faces }: { ministers: Leader[]; system: Government; faces: Record<string, FaceCredit> | undefined }) {
  return (
    <>
      {ministers.length > 0 && (
        <ul className="power-ministers">
          {ministers.map((m) => {
            const [, label, Mark] = PORTFOLIOS.find(([office]) => office.test(m.office)) ?? [null, m.office, PersonIcon];
            return <li key={m.name + m.office} title={m.office}>{faces?.[m.name] ? <Face name={m.name} credit={faces[m.name]} /> : <Mark />}<span>{label}</span><b>{m.name}</b></li>;
          })}
        </ul>
      )}
      {departments.length > 0 && <Chips label={`${departments.length} departments`} names={departments} />}
      {agencies.length > 0 && <Chips label="Independent agencies, among others" names={agencies} />}
    </>
  );
}

const Chips = ({ label, names }: { label: string; names: string[] }) => (
  <div className="power-chips"><small>{label}</small><ul aria-label={label}>{names.map((n) => <li key={n}>{n}</li>)}</ul></div>
);
