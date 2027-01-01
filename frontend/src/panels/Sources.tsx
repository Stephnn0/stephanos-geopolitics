import { type ReactNode, useState } from "react";
import type { Outlet, Reporter, SourceDays } from "../api";
import { ago, fullDay } from "../format";
import { safeUrl } from "../links";
import { Past } from "../country/Past";
import { useCountries, useNow, useSources, useStories } from "../queries";
import { CountrySelect } from "./CountrySelect";
import { Loading } from "./Loading";
import { Logo } from "./Logo";
import { SourceLink } from "./SourceLink";

const PERIODS: { key: SourceDays; label: string }[] = [
  { key: 7, label: "7 days" },
  { key: 30, label: "30 days" },
  { key: 400, label: "All stored" },
];
const TOP = 20;

/** Where the information comes from: the websites, the people who write, and the datasets. */
export function Sources() {
  const [days, setDays] = useState<SourceDays>(7);
  const { data, isPending } = useSources(days);
  const { data: countries = [] } = useCountries();
  const [country, setCountry] = useState("");
  const [year, setYear] = useState<number | null>(null);
  return (
    <div className="sources">
      <CountrySelect label="Websites reporting on" value={country} countries={countries} none="All countries" onChange={setCountry} />
      {country && <Past key={country} iso3={country} show="websites" year={year} onYear={setYear} />}
      <div className="segments" role="group" aria-label="Period">
        {PERIODS.map(({ key, label }) => (
          <button key={key} aria-pressed={days === key} onClick={() => setDays(key)}>
            {label}
          </button>
        ))}
      </div>
      {!data && isPending && <Loading label="Loading sources" rows={8} />}
      {!data && !isPending && <p className="muted">Sources could not be loaded. They will be tried again when you come back.</p>}
      {data && (
        <>
          <p>
            {data.stories.toLocaleString()} stories from {data.outlet_count.toLocaleString()} websites, by{" "}
            {data.reporter_count.toLocaleString()} named reporters.
          </p>
          <div className="columns">
            <Ranked title="News websites" about="By number of stories about events in this app." items={data.outlets} none="No stories stored yet. They arrive within a few minutes.">
              {(o) => <OutletRow key={o.domain} outlet={o} />}
            </Ranked>
            <Ranked
              title="Reporters"
              about={
                data.reporters_since && data.named !== null
                  ? `Counted since ${fullDay(data.reporters_since)}. Only ${Math.round(100 * data.named)}% of stories name a person, so many reporters are missing.`
                  : ""
              }
              items={data.reporters}
              none="No reporters stored yet. The first ones arrive within a few minutes."
            >
              {(r) => <ReporterRow key={r.name} reporter={r} />}
            </Ranked>
          </div>
          <section aria-label="Data sources">
            <h3>Data sources</h3>
            <p className="muted">Everything that is not news: figures, forecasts, lists and maps.</p>
            <ul className="datasets">
              {data.data.map((d) => (
                <li key={d.name}>
                  <Logo domain={d.domain} name={d.name} />
                  <span>
                    <SourceLink url={d.url}>{d.name}</SourceLink>
                    <small>{d.gives}</small>
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <p className="muted note">
            A high place means much coverage, not good or neutral coverage. Two people with the same name are counted as one.
            Names come from the websites through GDELT; logos belong to their owners.
          </p>
        </>
      )}
    </div>
  );
}

type RankedProps<T> = { title: string; about: string; items: T[]; none: string; children: (item: T) => ReactNode };

function Ranked<T>({ title, about, items, none, children }: RankedProps<T>) {
  const [all, setAll] = useState(false);
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      {items.length === 0 ? <p className="muted">{none}</p> : <p className="muted">{about}</p>}
      <ol className="ranked">{(all ? items : items.slice(0, TOP)).map(children)}</ol>
      {!all && items.length > TOP && (
        <button className="more" onClick={() => setAll(true)}>
          Show all {items.length}
        </button>
      )}
    </section>
  );
}

function OutletRow({ outlet: { domain, name, stories } }: { outlet: Outlet }) {
  return (
    <Row name={name} stories={stories} logo={<Logo domain={domain} name={name} />} by={{ outlet: domain }}>
      <SourceLink url={`https://${domain}/`}>{domain}</SourceLink>
    </Row>
  );
}

function ReporterRow({ reporter: { name, stories, outlets } }: { reporter: Reporter }) {
  const shown = outlets.slice(0, 3).map((o) => o.name).join(", ");
  const more = outlets.length - 3;
  return (
    <Row name={name} stories={stories} logo={<Logo domain={outlets[0].domain} name={outlets[0].name} />} by={{ reporter: name }}>
      {more > 0 ? `${shown} and ${more} more` : shown}
    </Row>
  );
}

type RowProps = { name: string; stories: number; logo: ReactNode; by: { outlet: string } | { reporter: string }; children: ReactNode };

function Row({ name, stories, logo, by, children }: RowProps) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <div>
        {logo}
        <span>
          <button aria-expanded={open} onClick={() => setOpen(!open)}>
            {name}
          </button>
          <small>{children}</small>
        </span>
        <span className="number">{stories.toLocaleString()}</span>
      </div>
      {open && <Latest by={by} />}
    </li>
  );
}

function Latest({ by }: { by: RowProps["by"] }) {
  const { data, isPending } = useStories(by);
  const now = useNow();
  const stories = data?.filter((s) => safeUrl(s.url));
  if (!stories) return <p className="muted">{isPending ? "Loading stories." : "Stories could not be loaded."}</p>;
  if (stories.length === 0) return <p className="muted">No headlines stored. They are kept for 14 days.</p>;
  return (
    <div className="latest">
      {stories.map((s) => (
        <p key={s.url}>
          <SourceLink url={s.url}>{s.title}</SourceLink> <small>{`${s.domain}, ${ago(s.added_at, now)}`}</small>
        </p>
      ))}
    </div>
  );
}
