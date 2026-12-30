import type { Window } from "../api";
import { CheckIcon, ChevronIcon } from "../icons";
import { type TodayView, useTracker } from "../state";
import { WINDOW_LABEL } from "./labels";
import { useMenu } from "./useMenu";

const VIEWS: { key: TodayView; label: string }[] = [
  { key: "countries", label: "Countries by news" },
  { key: "latest", label: "Latest events" },
  { key: "guide", label: "Explained" },
];
const WINDOWS = Object.keys(WINDOW_LABEL) as Window[];

/** What Today shows, and for which period, behind one button. */
export function ViewMenu() {
  const { todayView, setTodayView, window, setWindow } = useTracker();
  const { open, setOpen, close, root, trigger, onKeyDown } = useMenu();
  const view = VIEWS.find((v) => v.key === todayView)!.label;
  const timed = todayView === "countries";
  const choose = (change: () => void) => () => {
    change();
    close();
  };
  return (
    <div className="filter view-menu" ref={root} onKeyDown={onKeyDown}>
      <button
        ref={trigger}
        className="filter-trigger"
        aria-expanded={open}
        aria-label={`Show: ${view}${timed ? `, last ${WINDOW_LABEL[window]}` : ""}`}
        onClick={() => setOpen(!open)}
      >
        {timed ? WINDOW_LABEL[window] : view}
        <ChevronIcon />
      </button>
      {open && (
        <div className="menu">
          <div role="group" aria-labelledby="menu-view">
            <p id="menu-view">Show</p>
            {VIEWS.map(({ key, label }) => (
              <button key={key} aria-pressed={todayView === key} onClick={choose(() => setTodayView(key))}>
                {label} {todayView === key && <CheckIcon />}
              </button>
            ))}
          </div>
          {timed && (
            <div role="group" aria-labelledby="menu-period">
              <p id="menu-period">News from the last</p>
              {WINDOWS.map((w) => (
                <button key={w} aria-pressed={window === w} onClick={choose(() => setWindow(w))}>
                  {WINDOW_LABEL[w]} {window === w && <CheckIcon />}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
