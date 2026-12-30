import type { CountryScore, PairDetail } from "../api";
import { BLUE, RED } from "../categories";
import { LineChart } from "../charts/LineChart";
import { dayLabel, ordinal } from "../format";
import { LearnLink } from "../learn/LearnLink";
import { usePair } from "../queries";
import { useTracker } from "../state";
import { CountrySelect } from "./CountrySelect";
import { EventList } from "./EventList";
import { Loading } from "./Loading";

/** Any two countries: conflict and cooperation by day, and how far apart they vote at the UN. */
export function Relationship({ countries }: { countries: CountryScore[] }) {
  const { pair, openPair } = useTracker();
  const [a, b] = pair;
  const { data, isError } = usePair(a, b);
  return (
    <section aria-label="Two countries">
      <h2>How two countries get along</h2>
      <p className="muted">
        Based on news coverage and UN votes. It cannot see private diplomacy.{" "}
        <LearnLink id="talk-and-action">Talk against action</LearnLink>
      </p>
      <div className="fields">
        <CountrySelect label="First country" value={a} countries={countries} without={[b]} onChange={(v) => openPair(v, b)} />
        <CountrySelect label="Second country" value={b} countries={countries} without={[a]} onChange={(v) => openPair(a, v)} />
      </div>
      {data ? (
        <Detail data={data} />
      ) : isError ? (
        <p className="muted">Could not load this pair. Is the app still running?</p>
      ) : (
        <Loading label="Loading the relationship" rows={5} />
      )}
    </section>
  );
}

function Detail({ data }: { data: PairDetail }) {
  const { a, b, days, votes, events } = data;
  const partial = days.filter((d) => !d.full).length;
  return (
    <div className="columns">
      <div>
        <h3>News by day</h3>
        {days.length === 0 ? (
          <p className="muted">No days stored yet. This fills in as the app runs.</p>
        ) : (
          <>
            <LineChart
              label={`Events between ${a.name} and ${b.name} by day`}
              labels={days.map((d) => dayLabel(d.day))}
              series={[
                { name: "Conflict", color: RED, values: days.map((d) => d.conflicts) },
                { name: "Cooperation", color: BLUE, values: days.map((d) => d.cooperation) },
              ]}
            />
            {partial > 0 && (
              <p className="muted note">
                {partial} of {days.length} days are missing or incomplete, because the app was off or the day is not
                over. Their counts are too low.
              </p>
            )}
          </>
        )}
        <h3>UN voting</h3>
        {votes ? (
          <p>
            {b.name} ranks {ordinal(votes.rank)} closest of {votes.of} countries to {a.name}, by how they voted in the
            UN General Assembly in {votes.year}. <span className="muted">Distance {votes.gap}, where 0 is the same.</span>
          </p>
        ) : (
          <p className="muted">No UN voting record for one of these.</p>
        )}
      </div>
      <div>
        <h3>Latest between them</h3>
        {events.length ? <EventList events={events} /> : <p className="muted">No events in the last 14 days.</p>}
      </div>
    </div>
  );
}
