import { useState } from "react";
import type { Company } from "../../api";
import { Loading } from "../../panels/Loading";
import { Logo } from "../../panels/Logo";
import { SourceLink } from "../../panels/SourceLink";
import { useCompanies } from "../../queries";
import { say } from "./model";

/** The best known technology companies of a country. */
export function Companies({ iso3 }: { iso3: string }) {
  const { data, isPending } = useCompanies(iso3);
  const [bySize, setBySize] = useState(false);
  if (!data) return isPending ? <Loading label="Loading companies" rows={4} /> : <p className="muted">The companies could not be loaded.</p>;
  const sized = data.filter((c) => c.revenue).sort((a, b) => b.revenue![0] - a.revenue![0]);
  const most = sized[0]?.revenue![0] ?? 1;
  const shown = bySize ? sized : data;
  return (
    <section className="companies" aria-label="Technology companies">
      <h3>Technology companies</h3>
      {data.length === 0 && <p className="muted">No well-known technology company is listed for this place.</p>}
      {sized.length > 1 && (
        <div className="segments" role="group" aria-label="Order">
          <button aria-pressed={!bySize} onClick={() => setBySize(false)}>Best known</button>
          <button aria-pressed={bySize} onClick={() => setBySize(true)}>Largest revenue</button>
        </div>
      )}
      <ol>{shown.map((c) => <Card key={c.name} company={c} most={most} />)}</ol>
      {data.length > 0 && (
        <p className="muted note">
          <SourceLink url="https://www.wikidata.org/">Wikidata</SourceLink>, December 2026. Some companies and figures are missing, and a
          company counts where it is registered.
        </p>
      )}
    </section>
  );
}

function Card({ company: { name, field, since, domain, revenue, staff }, most }: { company: Company; most: number }) {
  return (
    <li>
      <Logo domain={domain ?? ""} name={name} />
      <div>
        <strong>{domain ? <SourceLink url={`https://${domain}/`}>{name}</SourceLink> : name}</strong>
        <small>{[field, since && `since ${since}`, staff && `${say(staff[0], "number")} staff (${staff[1]})`].filter(Boolean).join(" · ")}</small>
      </div>
      {revenue && (
        <div className="company-size">
          <span><i style={{ width: `${Math.max(1, (100 * revenue[0]) / most)}%` }} /></span>
          <small><b>{say(revenue[0], "money")}</b> revenue, {revenue[1]}</small>
        </div>
      )}
    </li>
  );
}
