import { type FormEvent, useState } from "react";
import { addHypothesis, type Assumption, diagnostic, type Evidence, inconsistency, leastContradicted, type Mark, removeHypothesis } from "../ach";
import type { Analysis } from "../api";
import { discardDraft, useDrafts } from "../drafts";
import { localDay } from "../format";
import { BackIcon, CloseIcon } from "../icons";
import { LearnLink } from "../learn/LearnLink";
import { domainOf, safeUrl } from "../links";
import { useAddAnalysis, useAnalyses, useAnalysisEditor, useDeleteAnalysis } from "../queries";
import { useTracker } from "../state";
import { Loading } from "./Loading";
import { NotSaved } from "./Signposts";
import { SourceLink } from "./SourceLink";

const MOST_EXPLANATIONS = 8;
const MOST_LINES = 100; // of evidence, and of assumptions; the server refuses more
const MARKS: { key: Mark; label: string }[] = [
  { key: "CC", label: "Strongly fits" },
  { key: "C", label: "Fits" },
  { key: "N", label: "Says nothing" },
  { key: "I", label: "Contradicts" },
  { key: "II", label: "Strongly contradicts" },
];
const CREDIBILITY = [
  { key: 1, label: "Weak source" },
  { key: 2, label: "Fair source" },
  { key: 3, label: "Strong source" },
];
const CONFIDENCE: { key: Assumption["confidence"]; label: string }[] = [
  { key: "solid", label: "Solid" },
  { key: "caveated", label: "Holds with limits" },
  { key: "unsupported", label: "Unsupported" },
];

/** Rival explanations tested against the same evidence. */
export function Analyses() {
  const { draft, clearDraft } = useTracker();
  const { data, isPending, refetch } = useAnalyses();
  const [openId, setOpenId] = useState<number | null>(null);
  const drafts = useDrafts();
  if (!data) {
    return isPending ? <Loading label="Loading your analyses" rows={6} /> : <p className="muted">Your analyses could not be loaded.</p>;
  }
  const opened = data.find((a) => a.id === openId);
  if (opened) {
    const reload = async () => {
      await refetch();
      discardDraft(opened.id);
    };
    return <Editor key={opened.id} saved={opened} onReload={reload} onCopied={setOpenId} onClose={() => setOpenId(null)} />;
  }
  return (
    <div className="columns">
      <section aria-label="Your analyses">
        <h2>Your analyses</h2>
        {draft && (
          <div className="met">
            <p>Choose the analysis for this evidence, or start a new one: {draft.text}</p>
            <button className="secondary" onClick={clearDraft}>
              Cancel
            </button>
          </div>
        )}
        {data.length === 0 && <p className="muted">No analyses yet.</p>}
        <ul className="saved">
          {data.map((a) => (
            <li key={a.id}>
              <button onClick={() => setOpenId(a.id)}>
                {drafts.current(a).title}
                <small>
                  {a.hypotheses.length} explanations, {a.evidence.length} {a.evidence.length === 1 ? "piece" : "pieces"} of evidence, {localDay(a.updated_at)}
                </small>
                {drafts.isUnsaved(a.id) && <strong>Not saved yet</strong>}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <NewAnalysis onAdded={(a) => setOpenId(a.id)} />
    </div>
  );
}

function NewAnalysis({ onAdded }: { onAdded: (a: Analysis) => void }) {
  const add = useAddAnalysis();
  const [title, setTitle] = useState("");
  const [first, setFirst] = useState("");
  const [rival, setRival] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    add.mutate({ title, hypotheses: [first, rival], evidence: [], assumptions: [] }, { onSuccess: onAdded });
  };
  return (
    <section aria-label="New analysis">
      <h2>New analysis</h2>
      <p className="muted">
        Write down rival explanations, then look for evidence against each one.{" "}
        <LearnLink id="competing-hypotheses">How this works</LearnLink>
      </p>
      <form className="stack" onSubmit={submit}>
        <TextField label="What are you trying to explain?" value={title} onChange={setTitle} />
        <TextField label="First explanation" value={first} onChange={setFirst} />
        <TextField label="A rival explanation" value={rival} onChange={setRival} />
        <button className="primary" disabled={add.isPending}>
          Start analysis
        </button>
        {add.isError && <NotSaved />}
      </form>
    </section>
  );
}

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input required pattern=".*\S.*" maxLength={300} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** One text field with a button, for adding a line to a list. */
function AddLine({ label, button, onAdd }: { label: string; button: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onAdd(text.trim());
    setText("");
  };
  return (
    <form className="fields" onSubmit={submit}>
      <TextField label={label} value={text} onChange={setText} />
      <button className="secondary">{button}</button>
    </form>
  );
}

type EditorProps = { saved: Analysis; onReload: () => void; onCopied: (id: number) => void; onClose: () => void };

function Editor({ saved, onReload, onCopied, onClose }: EditorProps) {
  const { analysis: a, edit, problem } = useAnalysisEditor(saved);
  const copy = useAddAnalysis();
  const remove = useDeleteAnalysis();
  const [deleting, setDeleting] = useState(false);
  const best = leastContradicted(a);
  return (
    <div className="analysis">
      <button className="back" onClick={onClose}>
        <BackIcon /> All analyses
      </button>
      <h2>{a.title}</h2>
      <p role="status">
        {a.evidence.length === 0
          ? "Add evidence below, then mark how each explanation deals with it."
          : best.length === 0
            ? "Nothing separates your explanations yet. Look for evidence that contradicts one of them."
            : `Least contradicted by your evidence: ${best.join(", ")}`}
      </p>
      {best.length > 0 && <p className="muted">That is not proof. It depends on what you listed and how you marked it.</p>}
      {problem === "outdated" && (
        <div className="met unsaved" role="alert">
          <p>This analysis was changed in another tab. What you changed here since then is not saved.</p>
          <button
            className="secondary"
            disabled={copy.isPending}
            onClick={() =>
              copy.mutate(
                { title: `${a.title.slice(0, 293)} (copy)`, hypotheses: a.hypotheses, evidence: a.evidence, assumptions: a.assumptions },
                {
                  onSuccess: (added) => {
                    discardDraft(a.id);
                    onCopied(added.id);
                  },
                },
              )
            }
          >
            Keep mine as a copy
          </button>
          <button className="secondary" onClick={onReload}>
            Drop my changes and load the newer version
          </button>
          {copy.isError && <NotSaved />}
        </div>
      )}
      {problem === "failed" && (
        <div className="met unsaved" role="alert">
          <p>Could not save. Your changes are only in this browser tab.</p>
          <button className="secondary" onClick={() => edit({})}>
            Try again
          </button>
        </div>
      )}
      {a.evidence.length > 0 && <Grid analysis={a} edit={edit} />}
      <div className="columns">
        <div>
          <Explanations analysis={a} edit={edit} />
          <Assumptions analysis={a} edit={edit} />
        </div>
        <EvidenceList analysis={a} edit={edit} />
      </div>
      {deleting ? (
        <div className="actions" role="group" aria-label="Delete this analysis?">
          <p>Delete this analysis and all its evidence?</p>
          <button className="primary" disabled={remove.isPending} onClick={() =>
              remove.mutate(a.id, {
                onSuccess: () => {
                  discardDraft(a.id);
                  onClose();
                },
              })
            }>
            Yes, delete it
          </button>
          <button className="secondary" onClick={() => setDeleting(false)}>
            Cancel
          </button>
          {remove.isError && <NotSaved />}
        </div>
      ) : (
        <button className="learn-link" onClick={() => setDeleting(true)}>
          Delete analysis
        </button>
      )}
    </div>
  );
}

type Part = { analysis: Analysis; edit: (change: Partial<Analysis>) => void };
const replaceAt = <T,>(list: T[], index: number, change: Partial<T>) =>
  list.map((item, i) => (i === index ? { ...item, ...change } : item));
const without = <T,>(list: T[], index: number) => list.filter((_, i) => i !== index);

/** Explanations are rows: a 2024 study tied that layout to less confirmation bias. */
function Grid({ analysis: a, edit }: Part) {
  const against = inconsistency(a);
  const mark = (e: number, h: number, value: Mark) =>
    edit({ evidence: replaceAt(a.evidence, e, { marks: a.evidence[e].marks.map((m, i) => (i === h ? value : m)) }) });
  return (
    <div className="scroll wide">
      <table className="table grid" aria-label="Explanations against evidence" role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">
              If this were true, would you expect to see it?
            </th>
            {a.evidence.map((e, i) => (
              <th scope="col" role="columnheader" key={i}>
                {i + 1}. {e.text}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {a.hypotheses.map((text, h) => (
            <tr role="row" key={h}>
              <th scope="row" role="rowheader">
                {text}
                <small>Against it: {against[h]}</small>
              </th>
              {a.evidence.map((e, i) => (
                <td role="cell" key={i} data-evidence={`${i + 1}. ${e.text}`}>
                  <select
                    aria-label={`${text}, given: ${e.text}`}
                    data-mark={e.marks[h]}
                    value={e.marks[h]}
                    onChange={(change) => mark(i, h, change.target.value as Mark)}
                  >
                    {MARKS.map((m) => (
                      <option key={m.key} value={m.key}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RemoveButton({ text, onClick }: { text: string; onClick: () => void }) {
  return (
    <button className="remove" aria-label={`Remove: ${text}`} onClick={onClick}>
      <CloseIcon />
    </button>
  );
}

function Explanations({ analysis: a, edit }: Part) {
  return (
    <section aria-label="Explanations">
      <h3>Explanations</h3>
      <ul className="rules">
        {a.hypotheses.map((text, h) => (
          <li key={h}>
            <span>{text}</span>
            {a.hypotheses.length > 2 && <RemoveButton text={text} onClick={() => edit(removeHypothesis(a, h))} />}
          </li>
        ))}
      </ul>
      {a.hypotheses.length < MOST_EXPLANATIONS && (
        <AddLine label="Another explanation" button="Add explanation" onAdd={(text) => edit(addHypothesis(a, text))} />
      )}
    </section>
  );
}

function Assumptions({ analysis: a, edit }: Part) {
  return (
    <section aria-label="Assumptions">
      <h3>Assumptions</h3>
      <p className="muted">What must be true for your reasoning to hold? If one is unsupported, check it first.</p>
      <ul className="rules">
        {a.assumptions.map((s, i) => (
          <li key={i}>
            <span>{s.text}</span>
            <select
              aria-label={`How sure: ${s.text}`}
              value={s.confidence}
              onChange={(e) =>
                edit({ assumptions: replaceAt(a.assumptions, i, { confidence: e.target.value as Assumption["confidence"] }) })
              }
            >
              {CONFIDENCE.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
            <RemoveButton text={s.text} onClick={() => edit({ assumptions: without(a.assumptions, i) })} />
          </li>
        ))}
      </ul>
      {a.assumptions.length < MOST_LINES && (
        <AddLine
          label="Something you take for granted"
          button="Add assumption"
          onAdd={(text) => edit({ assumptions: [...a.assumptions, { text, confidence: "unsupported" }] })}
        />
      )}
    </section>
  );
}

function EvidenceList({ analysis: a, edit }: Part) {
  const { draft, clearDraft } = useTracker();
  const [text, setText] = useState(draft?.text.slice(0, 300) ?? "");
  const [url, setUrl] = useState(draft?.url ?? "");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const added: Evidence = { text: text.trim(), url: url.trim(), credibility: 2, marks: a.hypotheses.map(() => "N") };
    edit({ evidence: [...a.evidence, added] });
    setText("");
    setUrl("");
    clearDraft();
  };
  return (
    <section aria-label="Evidence list">
      <h3>Evidence</h3>
      <ol className="rules evidence">
        {a.evidence.map((e, i) => (
          <li key={i}>
            <span>
              {i + 1}. {e.text}{" "}
              {e.url && <small>{safeUrl(e.url) ? <SourceLink url={e.url}>{domainOf(e.url)}</SourceLink> : e.url}</small>}
              {!diagnostic(e) && <small>It treats every explanation the same, so it does not help you choose.</small>}
            </span>
            <select
              aria-label={`How strong is the source: ${e.text}`}
              value={e.credibility}
              onChange={(c) =>
                edit({ evidence: replaceAt(a.evidence, i, { credibility: Number(c.target.value) as Evidence["credibility"] }) })
              }
            >
              {CREDIBILITY.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
            <RemoveButton text={e.text} onClick={() => edit({ evidence: without(a.evidence, i) })} />
          </li>
        ))}
      </ol>
      {a.evidence.length < MOST_LINES && (
        <form className="stack" onSubmit={submit}>
          <TextField label="Evidence" value={text} onChange={setText} />
          <label className="field">
            <span>Link to the source (optional)</span>
            <input maxLength={10_000} value={url} onChange={(e) => setUrl(e.target.value)} />
          </label>
          <button className="secondary">Add evidence</button>
        </form>
      )}
    </section>
  );
}
