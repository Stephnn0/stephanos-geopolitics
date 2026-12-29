import type { CountryScore, Status } from "../api";
import { ago } from "../format";
import { useNow } from "../queries";
import { type Section, useTracker } from "../state";
import { CountrySearch } from "./CountrySearch";

const SECTIONS: { key: Section; label: string }[] = [
  { key: "monitor", label: "Today" },
  { key: "history", label: "History maps" },
];

type Props = { status: Status | undefined; countries: CountryScore[] | undefined };

export function TopBar({ status, countries }: Props) {
  const now = useNow();
  const { section, setSection } = useTracker();
  return (
    <header className="topbar">
      <h1>Geo Tracker</h1>
      <nav className="sections" aria-label="Sections">
        {SECTIONS.map(({ key, label }) => (
          <button key={key} aria-current={section === key ? "page" : undefined} onClick={() => setSection(key)}>
            {label}
          </button>
        ))}
      </nav>
      {section === "monitor" && <CountrySearch countries={countries ?? []} />}
      {section === "monitor" && status?.last_success && <p className="updated">Updated {ago(status.last_success, now)}</p>}
    </header>
  );
}
