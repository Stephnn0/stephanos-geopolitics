import type { CountryScore } from "../api";
import { Analyses } from "../panels/Analyses";
import { Journal } from "../panels/Journal";
import { Watchlist } from "../panels/Watchlist";
import { type NotebookView, useTracker } from "../state";

const VIEWS: { key: NotebookView; label: string }[] = [
  { key: "forecasts", label: "Forecasts" },
  { key: "analyses", label: "Analyses" },
  { key: "watchlist", label: "Watchlist" },
];

/** What the person keeps: forecasts with a score, explanations tested against evidence, and countries to watch. */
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
      {notebookView === "forecasts" && <Journal countries={countries} />}
      {notebookView === "analyses" && <Analyses />}
      {notebookView === "watchlist" && <Watchlist countries={countries} />}
      <p className="muted note">Your notes are kept only on this computer and are never deleted automatically.</p>
    </main>
  );
}
