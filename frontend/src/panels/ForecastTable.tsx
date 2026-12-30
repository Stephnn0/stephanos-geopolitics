import type { AllForecasts } from "../api";
import { Flag } from "../flags";
import { amount, chance, monthLabel } from "../format";
import { useTracker } from "../state";
import { VIEWS_URL } from "./Forecast";
import { Loading } from "./Loading";
import { SourceLink } from "./SourceLink";
import { Stale } from "./Stale";

const TOP = 10;

/** The countries where fighting is most likely this month, according to VIEWS. */
export function ForecastTable({ data, failed }: { data: AllForecasts | undefined; failed: boolean }) {
  const { openCountry } = useTracker();
  const rows = data?.countries.slice(0, TOP) ?? [];
  return (
    <section aria-label="Where fighting is most likely">
      <h2>Where fighting is most likely{rows.length > 0 && `, ${monthLabel(rows[0].month)}`}</h2>
      {!data ? (
        failed ? <p className="muted">The forecast is unavailable right now.</p> : <Loading label="Loading forecasts" rows={5} />
      ) : (
        <>
          <p className="muted">Chance of 25 or more battle deaths in the month, in fighting that involves a government.</p>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Country</th>
                <th scope="col">Chance</th>
                <th scope="col">Expected deaths</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.iso3}>
                  <th scope="row">
                    <button onClick={() => openCountry(c.iso3)}>
                      <Flag iso2={c.iso2} /> {c.name}
                    </button>
                  </th>
                  <td>{chance(c.chance)}</td>
                  <td>{amount(c.deaths, "")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Stale age={data} source="VIEWS" />
          <p className="muted note">
            Forecast by <SourceLink url={VIEWS_URL}>VIEWS</SourceLink>, not by this app. CC BY-SA 4.0.
          </p>
        </>
      )}
    </section>
  );
}
