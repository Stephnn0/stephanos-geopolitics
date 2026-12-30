import type { CountryScore } from "../api";
import { Flag } from "../flags";
import { ago } from "../format";
import { useNow, useSeeSignposts, useSignposts, useWatched } from "../queries";
import { useTracker } from "../state";
import { CountryRow } from "./CountryRow";
import { NotSaved, ruleText } from "./Signposts";

/** The countries the person follows, and which of their signposts came true. */
export function Watchlist({ countries }: { countries: CountryScore[] }) {
  const { select } = useTracker();
  const { data: watched } = useWatched();
  const { data: signposts = [] } = useSignposts();
  const see = useSeeSignposts();
  const now = useNow();
  if (!watched) return null;
  const met = signposts.filter((s) => s.new);
  const followed = watched.flatMap((iso3) => countries.find((c) => c.iso3 === iso3) ?? []);
  return (
    <section className="watchlist" aria-label="Your watchlist">
      <h3>Your watchlist</h3>
      {met.length > 0 && (
        <div className="met">
          <ul>
            {met.map((s) => (
              <li key={s.id}>
                <button onClick={() => select(s.iso3)}>
                  <Flag iso2={s.iso2} /> {`${s.name}: ${ruleText(s)}`}
                </button>
                <small>{ago(s.met_at!, now)}</small>
              </li>
            ))}
          </ul>
          <button className="secondary" disabled={see.isPending} onClick={() => see.mutate(undefined)}>
            Mark as seen
          </button>
          {see.isError && <NotSaved />}
        </div>
      )}
      {watched.length === 0 && <p className="muted">Open a country and press Watch to keep it here.</p>}
      <ol className="continents">
        {followed.map((c) => (
          <li key={c.iso3}>
            <CountryRow country={c} />
          </li>
        ))}
      </ol>
    </section>
  );
}
