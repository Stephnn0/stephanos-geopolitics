import type { CountryScore, Status } from "../api";
import { ago } from "../format";
import { useNow } from "../queries";
import { useTracker } from "../state";
import { CountrySearch } from "./CountrySearch";

type Props = { status: Status | undefined; countries: CountryScore[] | undefined; met?: number };

export function TopBar({ status, countries, met = 0 }: Props) {
  const now = useNow();
  const { section, setSection } = useTracker();
  return (
    <header className="topbar">
      <h1>Geo Tracker</h1>
      {met > 0 && (
        <button className="met-link" onClick={() => setSection("monitor")}>
          {met} {met === 1 ? "signpost" : "signposts"} met
        </button>
      )}
      {section === "monitor" && <CountrySearch countries={countries ?? []} />}
      {section === "monitor" && status?.last_success && <p className="updated">Updated {ago(status.last_success, now)}</p>}
    </header>
  );
}
