import { type CSSProperties, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { BellIcon, BookIcon, CheckIcon, ClockIcon, FlagIcon, FlagsIcon, FlaskIcon, GaugeIcon, MapIcon, NewsIcon, PairIcon, RankIcon, ScalesIcon, ShipIcon, StampIcon, TargetIcon } from "../icons";
import { goToBlock } from "../country/facts";
import { type Kind, useTracker } from "../state";
import { LEVELS, nextStep, type Step, stepsOf, unitsOf } from "./steps";
import { useRead } from "./progress";

const ICONS: Record<string, () => ReactNode> = {
  "tool:history": MapIcon,
  "tool:latest": NewsIcon,
  "tool:countries": ClockIcon,
  "tool:pair": PairIcon,
  "tool:compare": ScalesIcon,
  "tool:sanctions": StampIcon,
  "tool:straits": ShipIcon,
  "tool:risk": GaugeIcon,
  "tool:analyses": FlaskIcon,
  "tool:watch": BellIcon,
  "tool:forecasts": TargetIcon,
  "tool:pages": FlagsIcon,
  "tool:guide": GaugeIcon,
  "tool:sources": NewsIcon,
};
/** How far each step swings from the middle, as a share of the trail's half width. Never 0, so a title always fits beside it. */
const SWING = [-1, -0.5, 0.5, 1, 0.5, -0.5];

const KINDS: { key: Kind; label: string }[] = [
  { key: "all", label: "Everything" },
  { key: "tool", label: "Tools" },
  { key: "lesson", label: "Lessons" },
];

/** The eight building blocks as one trail of lessons and tools, with the next step marked. */
export function Path() {
  const { level, setLevel, kind, setKind } = useTracker();
  const { read } = useRead();
  const [opened, setOpened] = useState<string | null>(null);
  const units = unitsOf(level, kind);
  const next = nextStep(stepsOf(level, kind), read);
  const page = useRef<HTMLElement>(null);

  // Coming back: show the next step, not the top of a long page.
  useEffect(() => {
    if (read.length > 0) page.current?.querySelector('[data-state="next"]')?.scrollIntoView?.({ block: "center" });
  }, []);

  const done = (steps: Step[]) => steps.filter((s) => read.includes(s.id)).length;
  const count = (steps: Step[]) => `${done(steps)} of ${steps.length}`;
  const change = (set: () => void) => {
    set();
    setOpened(null);
    page.current?.scrollTo?.(0, 0);
  };
  return (
    <main className="path" ref={page}>
      <div className="path-filter">
        <div role="group" aria-label="Level">
          {[{ key: "all" as const, label: "All" }, ...LEVELS].map(({ key, label }) => (
            <button key={key} data-level={key} aria-pressed={level === key} onClick={() => change(() => setLevel(key))}>
              {label}
              <small>{count(stepsOf(key, kind))}</small>
            </button>
          ))}
        </div>
      </div>
      <header>
        <h2>Learning</h2>
        <p className="muted">
          Geopolitics is how eight things act on each other. Each block has lessons, which are round, and tools, which are
          square. Start anywhere, nothing is locked.
        </p>
        <div className="segments" role="group" aria-label="Show">
          {KINDS.map(({ key, label }) => (
            <button key={key} aria-pressed={kind === key} onClick={() => change(() => setKind(key))}>
              {label}
            </button>
          ))}
        </div>
      </header>
      <nav className="block-map" aria-label="Building blocks">
        {units.map(({ key, title, Icon, steps }) => (
          <button key={key} data-complete={done(steps) === steps.length} onClick={() => goToBlock(key)}>
            <Icon />
            <span>{title}</span>
            <small>{count(steps)}</small>
          </button>
        ))}
      </nav>
      {units.map(({ key, title, about, Icon, steps }) => {
        const left = steps.length - done(steps);
        return (
          <section key={key} id={`block-${key}`} className="block" aria-label={title}>
            <header>
              <Icon />
              <h2>{title}</h2>
              <p>{about}</p>
            </header>
            <Trail steps={steps} read={read} next={next} opened={opened} setOpened={setOpened} />
            <p className="finish" data-complete={left === 0}>
              <FlagIcon />
              {left === 0 ? `${title} complete` : `${left} ${left === 1 ? "step" : "steps"} to finish ${title}`}
            </p>
          </section>
        );
      })}
    </main>
  );
}

type TrailProps = {
  steps: Step[];
  read: string[];
  next: Step | null;
  opened: string | null;
  setOpened: (id: string | null) => void;
};

function Trail({ steps, read, next, opened, setOpened }: TrailProps) {
  const swing = (i: number) => SWING[i % SWING.length];
  const done = (s: Step) => read.includes(s.id);
  return (
      <ol className="trail">
        <svg viewBox={`-1 0 2 ${steps.length}`} preserveAspectRatio="none" aria-hidden="true">
          {steps.slice(1).map((s, i) => {
            const [from, to] = [swing(i), swing(i + 1)];
            return (
              <path
                key={s.id}
                data-done={done(steps[i])}
                data-level={steps[i].level}
                d={`M${from} ${i + 0.5}C${from} ${i + 1} ${to} ${i + 1} ${to} ${i + 1.5}`}
              />
            );
          })}
        </svg>
        {steps.map((s, i) => (
          <StepItem
            key={s.id}
            step={s}
            swing={swing(i)}
            state={done(s) ? "done" : s === next ? "next" : "later"}
            open={opened === s.id}
            setOpen={(open) => setOpened(open ? s.id : null)}
          />
        ))}
      </ol>
  );
}

type StepProps = {
  step: Step;
  swing: number;
  state: "done" | "next" | "later";
  open: boolean;
  setOpen: (open: boolean) => void;
};

function StepItem({ step, swing, state, open, setOpen }: StepProps) {
  const { openLesson, goTo } = useTracker();
  const { read, toggle, mark } = useRead();
  const bubble = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) bubble.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [open]);

  const start = () => {
    if (step.kind === "lesson") return openLesson(step.id);
    mark(step.id); // opening a tool is the step
    goTo(step.open);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !open) return;
    setOpen(false);
    button.current?.focus();
  };
  const StepIcon = state === "done" ? CheckIcon : (ICONS[step.id] ?? (step.kind === "tool" ? RankIcon : BookIcon));
  const done = state === "done";
  const verb = step.kind === "lesson" ? (done ? "Read again" : "Start lesson") : done ? "Open again" : "Open tool";
  return (
    <li
      className="step"
      data-state={state}
      data-level={step.level}
      data-kind={step.kind}
      data-side={swing < 0 ? "left" : "right"}
      data-open={open}
      style={{ "--swing": swing } as CSSProperties}
      onKeyDown={onKeyDown}
    >
      <button ref={button} className="step-button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="disc">
          <StepIcon />
        </span>
        <span className="step-text">
          {state === "next" && <strong className="start">{read.length > 0 ? "Up next" : "Start here"}</strong>}
          <span className="step-title">{step.title}</span>
          <small>
            {step.kind === "lesson" ? "Lesson" : "Tool"}
            {done && ", Done"}
          </small>
        </span>
      </button>
      {open && (
        <div className="bubble" ref={bubble}>
          <p>{step.about}</p>
          <button className="primary" onClick={start}>
            {verb}
          </button>
          {done && (
            <button className="learn-link" onClick={() => toggle(step.id)}>
              Mark as not done
            </button>
          )}
        </div>
      )}
    </li>
  );
}
