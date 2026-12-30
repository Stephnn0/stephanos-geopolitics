import { useTracker } from "../state";

export function TopBar({ met = 0 }: { met?: number }) {
  const { goTo } = useTracker();
  return (
    <header className="topbar">
      <h1>Geo Tracker</h1>
      {met > 0 && (
        <button className="met-link" onClick={() => goTo({ section: "notebook", notebookView: "watchlist" })}>
          {met} {met === 1 ? "signpost" : "signposts"} met
        </button>
      )}
    </header>
  );
}
