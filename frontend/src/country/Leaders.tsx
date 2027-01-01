import type { FaceCredit, Leader } from "../api";
import { Credits, Face } from "./Face";
import { fullDay } from "../format";
import { Loading } from "../panels/Loading";
import { SourceLink } from "../panels/SourceLink";
import { Stale } from "../panels/Stale";
import { useFaces, useLeaders } from "../queries";

const FULL = 5;

/** The five most senior people, each with the date that shows how current it is. */
export function Leaders({ iso3 }: { iso3: string }) {
  const { data, isPending } = useLeaders(iso3);
  const { data: faces } = useFaces(iso3);
  const people = data?.people ?? [];
  return (
    <section className="leaders" aria-label="Who runs it">
      <h3>Who runs it</h3>
      {!data && isPending && <Loading label="Loading leaders" rows={5} />}
      {!data && !isPending && <p className="muted">The list of leaders is unavailable right now.</p>}
      {people.length > 0 && (
        <ol>
          {people.map((p) => (
            <Person key={`${p.name} ${!!faces}`} person={p} credit={faces?.[p.name]} />
          ))}
        </ol>
      )}
      {data && (
        <>
          {people.length < FULL && (
            <p className="muted note">
              {people.length === 0
                ? "No one could be confirmed from a current source."
                : `Only ${people.length} could be confirmed from a current source.`}
              {data.missing.length > 0 && ` ${data.missing.join(" and ")} could not be reached.`}
            </p>
          )}
          <Stale age={data} source="These sources" />
          <p className="muted note">
            Sources: <SourceLink url="https://www.wikidata.org/">Wikidata</SourceLink> and{" "}
            <SourceLink url="https://www.cia.gov/resources/world-leaders/">CIA World Leaders</SourceLink>. A very recent
            change may be missing.
          </p>
          <Credits faces={faces} names={people.map((p) => p.name)} />
        </>
      )}
    </section>
  );
}

function Person({ person: { name, office, party, since, as_of }, credit }: { person: Leader; credit: FaceCredit | undefined }) {
  const date = since ? `since ${fullDay(since)}` : as_of ? `listed on ${fullDay(as_of)}` : null;
  return (
    <li>
      <Face name={name} credit={credit} />
      <strong>{name}</strong>
      <span>{office}</span>
      <small>{[party, date].filter(Boolean).join(", ")}</small>
    </li>
  );
}
