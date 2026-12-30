import { type FormEvent, useId, useState } from "react";
import type { Calibration, CountryScore, JournalForecast } from "../api";
import { Flag } from "../flags";
import { chanceWord, localDay } from "../format";
import { LearnLink } from "../learn/LearnLink";
import { useAddForecast, useDeleteForecast, useJournal, useResolveForecast, useUpdateForecast } from "../queries";
import { CountrySelect } from "./CountrySelect";
import { Loading } from "./Loading";
import { NotSaved } from "./Signposts";

const said = (percent: number) => `${percent}%, ${chanceWord(percent)}`;
/** YYYY-MM-DD where the person is. */
const localDate = (time: string | number) => new Date(time).toLocaleDateString("en-CA");
const today = () => localDate(Date.now());
const fullDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Forecasts with a date and a number, and a score once the answer is known. */
export function Journal({ countries }: { countries: CountryScore[] }) {
  const { data, isPending } = useJournal();
  if (!data) {
    return isPending ? <Loading label="Loading your forecasts" rows={6} /> : <p className="muted">Your forecasts could not be loaded.</p>;
  }
  const open = data.forecasts.filter((f) => f.outcome === null).sort((a, b) => a.due.localeCompare(b.due));
  const answered = data.forecasts.filter((f) => f.outcome !== null);
  return (
    <div className="columns">
      <NewForecast countries={countries} />
      <div>
        <h2>Open forecasts</h2>
        {open.length === 0 && <p className="muted">None yet. Pick a story from the latest events and say how it ends.</p>}
        {open.map((f) => (
          <Item key={f.id} forecast={f} />
        ))}
        <CalibrationTable data={data.calibration} />
        {answered.length > 0 && <h2>Answered</h2>}
        {answered.map((f) => (
          <Item key={f.id} forecast={f} />
        ))}
      </div>
    </div>
  );
}

function ChanceSlider({ value, onChange }: { value: number; onChange: (percent: number) => void }) {
  const id = useId();
  return (
    <div className="field chance">
      <label htmlFor={id}>How likely is it?</label>
      <output htmlFor={id}>{said(value)}</output>
      <input
        id={id}
        type="range"
        min={1}
        max={99}
        value={value}
        aria-valuetext={said(value)}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

function NewForecast({ countries }: { countries: CountryScore[] }) {
  const add = useAddForecast();
  const [question, setQuestion] = useState("");
  const [due, setDue] = useState("");
  const [iso3, setIso3] = useState("");
  const [reason, setReason] = useState("");
  const [chance, setChance] = useState(50);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    add.mutate(
      { question, iso3: iso3 || null, due, chance, reason },
      {
        onSuccess: () => {
          setQuestion("");
          setDue("");
          setIso3("");
          setReason("");
          setChance(50);
        },
      },
    );
  };
  return (
    <section aria-label="New forecast">
      <h2>New forecast</h2>
      <p className="muted">
        Write it so that anyone could check the answer. <LearnLink id="forecasting">How to forecast well</LearnLink>
      </p>
      <form className="stack" onSubmit={submit}>
        <label className="field">
          <span>What might happen?</span>
          <input
            required
            pattern=".*\S.*"
            maxLength={300}
            placeholder="Talks end in a signed agreement"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
        </label>
        <label className="field">
          <span>By when?</span>
          <input type="date" required min={today()} value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
        <CountrySelect label="Country" none="No country" value={iso3} countries={countries} onChange={setIso3} />
        <label className="field">
          <span>How often has something like this happened before?</span>
          <textarea rows={2} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <ChanceSlider value={chance} onChange={setChance} />
        <button className="primary" disabled={add.isPending}>
          Save forecast
        </button>
        {add.isError && <NotSaved />}
      </form>
    </section>
  );
}

function Item({ forecast: f }: { forecast: JournalForecast }) {
  const [editing, setEditing] = useState(false);
  const resolve = useResolveForecast();
  const remove = useDeleteForecast();
  const latest = f.updates[f.updates.length - 1];
  const due = f.due < today();
  const busy = resolve.isPending || remove.isPending;
  const [asking, setAsking] = useState<"happened" | "not" | "delete" | null>(null);
  return (
    <article className="forecast-item" aria-label={f.question}>
      <h3>
        {f.country && <Flag iso2={f.country.iso2} />} {f.question}
      </h3>
      <p>
        <strong>{said(f.final ?? latest.chance)}</strong>{" "}
        <span className="muted">
          {f.outcome !== null ? "was your last estimate before the answer was known" : `by ${fullDay(f.due)}${due ? ", which has passed" : ""}`}
        </span>
      </p>
      {f.outcome !== null && (
        <p>
          <strong>{f.outcome ? "Happened" : "Did not happen"}</strong>{" "}
          <span className="muted">{`Score ${f.score!.toFixed(2)}. 0 is perfect, 0.25 is a coin flip.`}</span>
        </p>
      )}
      <ol className="estimates">
        {f.updates.map((u) => (
          <li key={u.made_at + u.chance}>{`${localDay(u.made_at)}: ${u.chance}%${u.reason && `. ${u.reason}`}`}</li>
        ))}
      </ol>
      {editing && <NewEstimate forecast={f} chance={latest.chance} onDone={() => setEditing(false)} />}
      {asking === "delete" && (
        <div className="actions" role="group" aria-label="Delete this forecast?">
          <p>Delete this forecast?</p>
          <button className="primary" disabled={busy} onClick={() => remove.mutate(f.id)}>
            Delete
          </button>
          <button className="secondary" onClick={() => setAsking(null)}>
            Cancel
          </button>
        </div>
      )}
      {(asking === "happened" || asking === "not") && (
        <Answer
          happened={asking === "happened"}
          created={f.created_at}
          busy={busy}
          onCancel={() => setAsking(null)}
          onSave={(answer) => resolve.mutate({ id: f.id, ...answer }, { onSuccess: () => setAsking(null) })}
        />
      )}
      {f.outcome === null && !editing && !asking && (
        <div className="actions">
          {!due && (
            <button className="secondary" onClick={() => setEditing(true)}>
              Change my estimate
            </button>
          )}
          <button className="secondary" onClick={() => setAsking("happened")}>
            It happened
          </button>
          <button className="secondary" onClick={() => setAsking("not")}>
            It did not
          </button>
          <button className="learn-link" onClick={() => setAsking("delete")}>
            Delete
          </button>
        </div>
      )}
      {(resolve.isError || remove.isError) && <NotSaved />}
    </article>
  );
}

type AnswerProps = {
  happened: boolean;
  created: string;
  busy: boolean;
  onCancel: () => void;
  onSave: (answer: { happened: boolean; known_at: string }) => void;
};

/** An answer is final. Its day matters: an estimate made once the outcome was known is not a forecast. */
function Answer({ happened, created, busy, onCancel, onSave }: AnswerProps) {
  const [known, setKnown] = useState(happened ? "" : today());
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave({ happened, known_at: new Date(`${known}T00:00`).toISOString() }); // the start of that day, here
  };
  return (
    <form className="stack" onSubmit={submit}>
      <p>Record that it {happened ? "happened" : "did not happen"}? This cannot be changed later.</p>
      <label className="field">
        <span>{happened ? "When did it happen?" : "When was that clear?"}</span>
        <input
          type="date"
          required
          min={localDate(created)}
          max={today()}
          value={known}
          onChange={(e) => setKnown(e.target.value)}
        />
      </label>
      <p className="muted">Estimates you made from that day on do not count, except your first.</p>
      <div className="actions">
        <button className="primary" disabled={busy}>
          Yes, record it
        </button>
        <button type="button" className="secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function NewEstimate({ forecast, chance: start, onDone }: { forecast: JournalForecast; chance: number; onDone: () => void }) {
  const update = useUpdateForecast();
  const [chance, setChance] = useState(start);
  const [reason, setReason] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    update.mutate({ id: forecast.id, chance, reason }, { onSuccess: onDone });
  };
  return (
    <form className="stack" onSubmit={submit}>
      <ChanceSlider value={chance} onChange={setChance} />
      <label className="field">
        <span>What changed?</span>
        <input maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <div className="actions">
        <button className="primary" disabled={update.isPending}>
          Save estimate
        </button>
        <button type="button" className="secondary" onClick={onDone}>
          Cancel
        </button>
      </div>
      {update.isError && <NotSaved />}
    </form>
  );
}

function CalibrationTable({ data }: { data: Calibration }) {
  return (
    <section aria-label="How good are you?">
      <h2>How good are you?</h2>
      {data.score !== null && (
        <p>
          Average score {data.score.toFixed(2)}. <span className="muted">0 is perfect, 0.25 is a coin flip.</span>
        </p>
      )}
      {data.bands === null ? (
        <p className="muted">
          {data.resolved} of {data.needed} answers. After {data.needed}, this shows whether the things you call 80% happen
          about 80% of the time.
        </p>
      ) : (
        <table className="table" aria-label="Your calibration">
          <thead>
            <tr>
              <th scope="col">Estimates</th>
              <th scope="col">You said</th>
              <th scope="col">Happened</th>
              <th scope="col">Count</th>
            </tr>
          </thead>
          <tbody>
            {data.bands.map((b) => (
              <tr key={b.from}>
                <th scope="row">
                  {b.from}% to {b.to}%
                </th>
                <td>{b.average_chance}%</td>
                <td>{b.happened}%</td>
                <td>{b.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
