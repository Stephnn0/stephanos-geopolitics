import { useState } from "react";
import type { CountryScore, Status, Summary, TrackerEvent } from "../api";
import { Involved } from "../flags";
import { ago, localTime } from "../format";
import { ChevronIcon, RefreshIcon } from "../icons";
import { useNow, useRefresh, useSummaries, useTop } from "../queries";
import { useTracker } from "../state";
import { EventSource, eventText } from "./EventText";
import { WINDOW_LABEL } from "./labels";
import { Loading } from "./Loading";
import { MoodBar } from "./MoodBar";

type Props = { countries: CountryScore[] | undefined; status: Status | undefined };

/** Down the left of the globe: how fresh the news is, how much there is, and the three biggest stories. */
export function Pulse({ countries, status }: Props) {
  const [open, setOpen] = useState(false); // matters on a phone only; wider screens always show it all
  return (
    <aside className="pulse" aria-label="The news now" data-open={open}>
      <Freshness status={status} />
      <button className="pulse-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        News today <ChevronIcon />
      </button>
      <div className="pulse-more">
        <Amount countries={countries} />
        <TopNews />
      </div>
    </aside>
  );
}

function Freshness({ status }: { status: Status | undefined }) {
  const now = useNow();
  const refresh = useRefresh();
  const busy = refresh.isPending || !!status?.syncing;
  const result = refresh.isError ? "The refresh failed. Is the server running?"
    : refresh.data?.offline ? "GDELT could not be reached."
    : refresh.data?.last_error ? "Some of the news could not be loaded."
    : status?.data_through && `Newest news from ${localTime(status.data_through)}`;
  return (
    <section className="freshness" aria-label="Last refresh">
      <p role="status">
        <strong>{busy ? "Refreshing" : status?.last_success ? `Refreshed ${ago(status.last_success, now)}` : "Not refreshed yet"}</strong>
        {result && <small>{result}</small>}
      </p>
      <button className="refresh" aria-label="Refresh" title="New reports come every 15 minutes" aria-disabled={busy} data-busy={busy} onClick={() => { if (!busy) refresh.mutate(); }}>
        <RefreshIcon />
      </button>
    </section>
  );
}

function Amount({ countries }: { countries: CountryScore[] | undefined }) {
  const { window } = useTracker();
  if (!countries) return null;
  const sum = (key: "events" | "conflicts") => countries.reduce((n, c) => n + c[key], 0);
  return (
    <section aria-label="Amount of news">
      <p><strong>{sum("events").toLocaleString()}</strong> events in {WINDOW_LABEL[window]}</p>
      {sum("events") > 0 && <MoodBar bad={sum("conflicts")} events={sum("events")} />}
    </section>
  );
}

function TopNews() {
  const { data: top, isError } = useTop();
  const { data: summaries, isPending } = useSummaries(top);
  return (
    <section aria-label="Top 3 news">
      <h3>Top 3 news today</h3>
      {isError && !top ? <p className="muted">The top news is unavailable right now.</p>
        : top?.length === 0 ? <p className="muted">No news yet.</p>
        : !top || isPending ? <Loading label="Loading the top news" rows={3} />
        : <ol>{top.map((e) => <TopStory key={e.id} event={e} summary={summaries?.[e.id]} />)}</ol>}
    </section>
  );
}

function TopStory({ event, summary }: { event: TrackerEvent; summary: Summary | undefined }) {
  return (
    <li>
      <strong>{summary?.title ?? eventText(event)}</strong>
      {summary?.text && <p className="gist">{summary.text}</p>}
      <Involved countries={event.involved} />
      <small><EventSource event={event} /></small>
    </li>
  );
}
