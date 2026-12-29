import type { CountryScore, Status } from "../api";
import { ago } from "../format";
import { useNow } from "../queries";
import { CountrySearch } from "./CountrySearch";

type Props = { status: Status | undefined; countries: CountryScore[] | undefined };

export function TopBar({ status, countries }: Props) {
  const now = useNow();
  return (
    <header className="topbar">
      <h1>Geo Tracker</h1>
      <CountrySearch countries={countries ?? []} />
      {status?.last_success && <p className="updated">Updated {ago(status.last_success, now)}</p>}
    </header>
  );
}
