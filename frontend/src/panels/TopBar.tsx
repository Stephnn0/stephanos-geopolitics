import { MenuIcon } from "../icons";
import { useTracker } from "../state";

export function TopBar({ met = 0, onMenu }: { met?: number; onMenu: () => void }) {
  const { goTo } = useTracker();
  return (
    <header className="topbar">
      <button className="menu-button" aria-label="Menu" aria-haspopup="dialog" onClick={onMenu}><MenuIcon /></button>
      <h1>Geo Tracker</h1>
      {met > 0 && (
        <button className="met-link" onClick={() => goTo({ section: "globe", panel: "signposts" })}>
          {met} {met === 1 ? "signpost" : "signposts"} met
        </button>
      )}
    </header>
  );
}
