import type { Window } from "../api";
import { useTracker } from "../state";
import { WINDOW_LABEL } from "./labels";

const WINDOWS = Object.keys(WINDOW_LABEL) as Window[];

/** The period every count and score on screen covers. */
export function PeriodBar() {
  const { window, setWindow } = useTracker();
  return (
    <div className="period">
      <span id="period-label">News from the last</span>
      <div className="segments" role="group" aria-labelledby="period-label">
        {WINDOWS.map((w) => (
          <button key={w} aria-pressed={window === w} onClick={() => setWindow(w)}>
            {WINDOW_LABEL[w]}
          </button>
        ))}
      </div>
    </div>
  );
}
