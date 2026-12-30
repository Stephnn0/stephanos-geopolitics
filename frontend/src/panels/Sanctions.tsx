import { useSanctions } from "../queries";
import { LearnLink } from "../learn/LearnLink";
import { SourceLink } from "./SourceLink";
import { Stale } from "./Stale";

const TOP = 5;

/** Who on the US sanctions list has an address in this country. */
export function Sanctions({ iso3 }: { iso3: string }) {
  const { data, isPending } = useSanctions(iso3);
  return (
    <section aria-label="US sanctions">
      <h3>US sanctions</h3>
      {!data ? (
        <p className="muted">{isPending ? "Loading the sanctions list." : "The sanctions list is unavailable right now."}</p>
      ) : data.names === 0 ? (
        <p>No name on the US sanctions list has an address here.</p>
      ) : (
        <>
          <p>
            {`${data.names.toLocaleString()} ${data.names === 1 ? "name on the US sanctions list has" : "names on the US sanctions list have"} an address here. This does not mean the country itself is sanctioned.`}
          </p>
          <h4>Largest programmes</h4>
          <ul className="programs">
            {data.programs.slice(0, TOP).map(([program, names]) => (
              <li key={program}>
                <span>{program}</span>
                <span className="number">{names.toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {data && (
        <>
          <Stale age={data} source="The US Treasury" />
          <p className="muted note">
            Source: <SourceLink url="https://sanctionssearch.ofac.treas.gov/">US Treasury, OFAC</SourceLink>. Other
            countries keep their own lists. <LearnLink id="sanctions">Do sanctions work?</LearnLink>
          </p>
        </>
      )}
    </section>
  );
}
