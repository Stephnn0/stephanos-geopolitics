import { Flag } from "../flags";
import { ago } from "../format";
import { useNow, useSeeSignposts, useSignposts } from "../queries";
import { useTracker } from "../state";
import { NotSaved, ruleText } from "./Signposts";

/** The signposts that came true and were not looked at yet. */
export function SignpostsMet() {
  const { select } = useTracker();
  const { data: signposts } = useSignposts();
  const see = useSeeSignposts();
  const now = useNow();
  if (!signposts) return null;
  const met = signposts.filter((s) => s.new);
  if (met.length === 0) return <p className="muted">Nothing new. You set signposts under Security, on a country's page.</p>;
  return (
    <>
      <ul className="met">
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
    </>
  );
}
