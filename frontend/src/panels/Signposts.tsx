import { type FormEvent, useState } from "react";
import type { Metric24h, Signpost } from "../api";
import { CloseIcon, StarIcon } from "../icons";
import { LearnLink } from "../learn/LearnLink";
import { useAddSignpost, useRemoveSignpost, useSetWatched, useSignposts, useWatched } from "../queries";

export function WatchButton({ iso3 }: { iso3: string }) {
  const { data } = useWatched();
  const save = useSetWatched();
  if (!data) return null;
  const on = data.includes(iso3);
  return (
    <>
      <button className="watch" aria-pressed={on} disabled={save.isPending} onClick={() => save.mutate({ iso3, on: !on })}>
        <StarIcon /> Watch
      </button>
      {save.isError && <NotSaved />}
    </>
  );
}

export const NotSaved = () => (
  <p className="problem" role="alert">
    Could not save. Try again.
  </p>
);

const METRICS: { key: Metric24h; label: string; start: number | null; most: number }[] = [
  { key: "conflicts", label: "Conflict events in 24 hours", start: 100, most: 1_000_000 },
  { key: "score", label: "Tension", start: 60, most: 100 },
  { key: "unusual", label: "Conflict news is unusual", start: null, most: 0 },
];

/** "Tension reaches 60" */
export function ruleText({ metric, threshold }: Pick<Signpost, "metric" | "threshold">): string {
  if (metric === "unusual") return "Conflict news far above normal";
  const number = threshold?.toLocaleString();
  return metric === "score" ? `Tension reaches ${number}` : `Conflict events in 24 hours reach ${number}`;
}

/** Rules the person sets before the news arrives, so hindsight cannot move the line. */
export function CountrySignposts({ iso3 }: { iso3: string }) {
  const { data } = useSignposts();
  const add = useAddSignpost();
  const remove = useRemoveSignpost();
  const [metric, setMetric] = useState(METRICS[0]);
  const [threshold, setThreshold] = useState(String(METRICS[0].start));
  if (!data) return null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    add.mutate({ iso3, metric: metric.key, threshold: metric.start === null ? null : Number(threshold) });
  };
  return (
    <section aria-label="Signposts">
      <h3>Signposts</h3>
      <p className="muted">
        Decide now what would worry you, and the app tells you when it happens.{" "}
        <LearnLink id="indicators">Why this helps</LearnLink>
      </p>
      <ul className="rules">
        {data
          .filter((s) => s.iso3 === iso3)
          .map((s) => (
            <li key={s.id}>
              <span>{ruleText(s)}</span>
              {s.above && <strong>True now</strong>}
              <button aria-label={`Remove: ${ruleText(s)}`} disabled={remove.isPending} onClick={() => remove.mutate(s.id)}>
                <CloseIcon />
              </button>
            </li>
          ))}
      </ul>
      <form className="fields" onSubmit={submit}>
        <label className="field">
          <span>Tell me when</span>
          <select
            value={metric.key}
            onChange={(e) => {
              const next = METRICS.find((m) => m.key === e.target.value)!;
              setMetric(next);
              setThreshold(String(next.start));
            }}
          >
            {METRICS.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        {metric.start !== null && (
          <label className="field number-field">
            <span>reaches</span>
            <input
              type="number"
              required
              min={1}
              max={metric.most}
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
            />
          </label>
        )}
        <button className="secondary" disabled={add.isPending}>
          Add signpost
        </button>
      </form>
      {(add.isError || remove.isError) && <NotSaved />}
    </section>
  );
}
