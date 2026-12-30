import type { CountryScore } from "../api";
import { Analyses } from "../panels/Analyses";
import { Journal } from "../panels/Journal";
import { type NotebookView, useTracker } from "../state";

const VIEWS: { key: NotebookView; label: string }[] = [
  { key: "forecasts", label: "Forecasts" },
  { key: "analyses", label: "Analyses" },
];

/** What the person writes: forecasts with a score, and explanations tested against evidence. */
export function Notebook({ countries }: { countries: CountryScore[] }) {
  const { notebookView, setNotebookView } = useTracker();
  return (
    <main className="page notebook">
      <div className="segments" role="group" aria-label="Notebook view">
        {VIEWS.map(({ key, label }) => (
          <button key={key} aria-pressed={notebookView === key} onClick={() => setNotebookView(key)}>
            {label}
          </button>
        ))}
      </div>
      {notebookView === "forecasts" ? <Journal countries={countries} /> : <Analyses />}
      <p className="muted note">Your notes are kept only on this computer and are never deleted automatically.</p>
    </main>
  );
}
