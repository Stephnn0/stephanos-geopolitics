import type { Status, Window } from "../api";
import { CATEGORIES } from "../categories";
import { ago } from "../format";
import { useNow } from "../queries";
import { useTracker } from "../state";
import { Symbol } from "./EventText";

const WINDOWS: { key: Window; label: string }[] = [
  { key: "24h", label: "24 hours" },
  { key: "3d", label: "3 days" },
  { key: "7d", label: "7 days" },
];

export function TopBar({ status }: { status: Status | undefined }) {
  const { window, setWindow, categories, toggleCategory } = useTracker();
  const now = useNow();
  return (
    <header className="topbar">
      <h1>Geo Tracker</h1>
      <div className="windows" role="group" aria-label="Time window">
        {WINDOWS.map((w) => (
          <button key={w.key} aria-pressed={window === w.key} onClick={() => setWindow(w.key)}>
            {w.label}
          </button>
        ))}
      </div>
      <div className="categories" role="group" aria-label="Event categories">
        {CATEGORIES.map((c) => (
          <button key={c.key} aria-pressed={categories.includes(c.key)} onClick={() => toggleCategory(c.key)}>
            <Symbol category={c.key} />
            {c.label}
          </button>
        ))}
      </div>
      {status?.last_success && <p className="updated">Updated {ago(status.last_success, now)}</p>}
    </header>
  );
}
