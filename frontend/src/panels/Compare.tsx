import type { CSSProperties } from "react";
import type { CountryScore, Metric } from "../api";
import { Flag } from "../flags";
import { amount, ordinal } from "../format";
import { CloseIcon } from "../icons";
import { LearnLink } from "../learn/LearnLink";
import { useProfiles } from "../queries";
import { useTracker } from "../state";
import { CountrySelect } from "./CountrySelect";
import { Loading } from "./Loading";
import { SourceLink } from "./SourceLink";
import { Stale } from "./Stale";

const MOST = 4;

/** Up to four countries side by side, one domain at a time and never one total. */
export function Compare({ countries }: { countries: CountryScore[] }) {
  const { compared, openCompare } = useTracker();
  const { data, isPending } = useProfiles(compared);
  return (
    <section aria-label="Compare countries">
      <h2>Compare countries</h2>
      <p className="muted">
        Yearly figures, often a year or two old. There is no overall score, because different kinds of power do not add
        up. <LearnLink id="measuring-power">Why not?</LearnLink>
      </p>
      <ul className="chosen">
        {compared.map((iso3) => {
          const country = countries.find((c) => c.iso3 === iso3);
          const name = country?.name ?? iso3;
          return (
            <li key={iso3}>
              {country && <Flag iso2={country.iso2} />} {name}
              {compared.length > 1 && (
                <button aria-label={`Remove ${name}`} onClick={() => openCompare(compared.filter((c) => c !== iso3))}>
                  <CloseIcon />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {compared.length < MOST && (
        <div className="fields">
          <CountrySelect
            label="Add a country"
            value=""
            countries={countries}
            without={compared}
            onChange={(iso3) => openCompare([...compared, iso3])}
          />
        </div>
      )}
      {!data ? (
        isPending ? <Loading label="Loading figures" rows={8} /> : <p className="muted">These figures are unavailable right now.</p>
      ) : (
        <>
          {data.missing.length > 0 && (
            <p className="muted note">{data.missing.join(" and ")} could not be reached, so some figures are missing.</p>
          )}
          {data.countries[0].domains.map((domain, d) => (
            <div className="scroll wide" key={domain.key}>
              <table
                className="table compare"
                aria-label={domain.label}
                style={{ "--countries": data.countries.length } as CSSProperties}
              >
                <caption>{domain.label}</caption>
                <thead>
                  <tr>
                    <th scope="col" />
                    {data.countries.map((c) => (
                      <th scope="col" key={c.iso3}>
                        <Flag iso2={c.iso2} /> {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {domain.metrics.map((m, i) => (
                    <tr key={m.label}>
                      <th scope="row">{m.label}</th>
                      {data.countries.map((c) => (
                        <Value key={c.iso3} metric={c.domains[d].metrics[i]} />
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          <Stale age={data} source="A source" />
          <p className="muted note">
            Rank 1 is the highest value, which is not always the best. UNHCR counts only the people it helps, so Palestinians
            helped by another UN agency, UNRWA, are not in its figures. Sources:{" "}
            <SourceLink url="https://data.worldbank.org/">World Bank</SourceLink> and{" "}
            <SourceLink url="https://www.unhcr.org/refugee-statistics/">UNHCR</SourceLink>.
          </p>
        </>
      )}
    </section>
  );
}

function Value({ metric }: { metric: Metric }) {
  const { value, unit, year, rank, of } = metric;
  if (value === null) return <td className="muted">No data</td>;
  return (
    <td>
      {unit === "index" ? value.toFixed(1).replace("-", "\u2212") : amount(value, unit)}
      <small>
        {year}
        {rank !== null && `, ${ordinal(rank)} of ${of}`}
      </small>
    </td>
  );
}
