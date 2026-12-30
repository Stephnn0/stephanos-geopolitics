import { BLUE } from "../categories";
import { LineChart } from "../charts/LineChart";
import { chance, monthLabel } from "../format";
import { useForecast } from "../queries";
import { SourceLink } from "./SourceLink";
import { Stale } from "./Stale";

export const VIEWS_URL = "https://viewsforecasting.org/";

/** The chance of armed conflict in the months ahead, from an outside model. */
export function Forecast({ iso3 }: { iso3: string }) {
  const { data, isPending } = useForecast(iso3);
  return (
    <section aria-label="Conflict forecast">
      <h3>Conflict forecast</h3>
      {!data ? (
        <p className="muted">{isPending ? "Loading the forecast." : "The forecast is unavailable right now."}</p>
      ) : data.months.length === 0 ? (
        <p className="muted">VIEWS has no forecast for this country.</p>
      ) : (
        <>
          <p className="muted">Chance of 25 or more battle deaths in the month, in fighting that involves a government.</p>
          <ol className="next-months" aria-label="Next three months">
            {data.months.slice(0, 3).map((m) => (
              <li key={m.month}>
                <span>{monthLabel(m.month)}</span>
                <strong>{chance(m.chance)}</strong>
              </li>
            ))}
          </ol>
          <LineChart
            label="Chance of conflict by month"
            labels={data.months.map((m) => monthLabel(m.month))}
            series={[{ name: "Chance", color: BLUE, values: data.months.map((m) => 100 * m.chance) }]}
            format={(v) => chance(v / 100)}
            axis={(v) => `${v}%`}
          />
          <Stale age={data} source="VIEWS" />
          <p className="muted note">
            Forecast by <SourceLink url={VIEWS_URL}>VIEWS</SourceLink>, not by this app. CC BY-SA 4.0.
          </p>
        </>
      )}
    </section>
  );
}
