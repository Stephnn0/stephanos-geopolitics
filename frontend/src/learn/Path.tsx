import { type CSSProperties, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { BellIcon, BookIcon, CheckIcon, ClockIcon, FlagIcon, FlaskIcon, GaugeIcon, MapIcon, NewsIcon, PairIcon, ScalesIcon, ShipIcon, StampIcon, TargetIcon } from "../icons";
import { useTracker } from "../state";
import { LEVELS, nextStep, type Step, stepsOf, type Unit, UNITS } from "./steps";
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
};
/** How far each step swings from the middle, as a share of the trail's half width. Never 0, so a title always fits beside it. */
const SWING = [-1, -0.5, 0.5, 1, 0.5, -0.5];

/** Every lesson and tool as one trail, with the next step marked. */
export function Path() {
  const { level, setLevel } = useTracker();
  const { read } = useRead();
  const [opened, setOpened] = useState<string | null>(null);
  const next = nextStep(stepsOf(level), read);
  const page = useRef<HTMLElement>(null);

  // Coming back: show the next step, not the top of a long page.
  useEffect(() => {
    if (read.length > 0) page.current?.querySelector('[data-state="next"]')?.scrollIntoView?.({ block: "center" });
  }, []);

  const count = (key: typeof level) => {
    const steps = stepsOf(key);
    return `${steps.filter((s) => read.includes(s.id)).length} of ${steps.length}`;
  };
  return (
    <main className="path" ref={page}>
      <div className="path-filter">
        <div role="group" aria-label="Level">
          {[{ key: "all" as const, label: "All" }, ...LEVELS].map(({ key, label }) => (
            <button
              key={key}
              data-level={key}
              aria-pressed={level === key}
              onClick={() => {
                setLevel(key);
                setOpened(null);
                page.current?.scrollTo?.(0, 0);
              }}
            >
              {label}
              <small>{count(key)}</small>
            </button>
          ))}
        </div>
      </div>
      <header>
        <h2>Your path</h2>
        <p className="muted">Learn an idea, then use the tool that goes with it. Start anywhere, nothing is locked.</p>
      </header>
      {LEVELS.filter((l) => level === "all" || l.key === level).map(({ key, label, about }) => {
        const left = stepsOf(key).filter((s) => !read.includes(s.id)).length;
        return (
          <section key={key} className="level" data-level={key} aria-label={label}>
            <h2>{label}</h2>
            <p className="muted">{about}</p>
            {UNITS.filter((u) => u.level === key).map((unit) => (
              <Trail key={unit.title} unit={unit} read={read} next={next} opened={opened} setOpened={setOpened} />
            ))}
            <p className="finish" data-complete={left === 0}>
              <span className="disc">
                <FlagIcon />
              </span>
              {left === 0 ? `${label} complete` : `${left} ${left === 1 ? "step" : "steps"} to finish ${label}`}
            </p>
          </section>
        );
      })}
    </main>
  );
}

type TrailProps = {
  unit: Unit;
  read: string[];
  next: Step | null;
  opened: string | null;
  setOpened: (id: string | null) => void;
};

function Trail({ unit, read, next, opened, setOpened }: TrailProps) {
  const swing = (i: number) => SWING[i % SWING.length];
  const done = (s: Step) => read.includes(s.id);
  return (
    <>
      <h3 className="unit">
        {unit.title}
        <span>
          {unit.steps.filter(done).length} of {unit.steps.length}
        </span>
      </h3>
      <ol className="trail">
        <svg viewBox={`-1 0 2 ${unit.steps.length}`} preserveAspectRatio="none" aria-hidden="true">
          {unit.steps.slice(1).map((s, i) => {
            const [from, to] = [swing(i), swing(i + 1)];
            return (
              <path
                key={s.id}
                data-done={done(unit.steps[i])}
                d={`M${from} ${i + 0.5}C${from} ${i + 1} ${to} ${i + 1} ${to} ${i + 1.5}`}
              />
            );
          })}
        </svg>
        {unit.steps.map((s, i) => (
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
    </>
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
  const StepIcon = state === "done" ? CheckIcon : (ICONS[step.id] ?? BookIcon);
  const done = state === "done";
  const verb = step.kind === "lesson" ? (done ? "Read again" : "Start lesson") : done ? "Open again" : "Open tool";
  return (
    <li
      className="step"
      data-state={state}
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
