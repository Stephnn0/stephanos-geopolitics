import { PeopleList } from "../country/PeopleList";
import { usePeople } from "../queries";

/** Who the newest stories about a country name. Kept from the day this was added. */
export function PeopleNow({ iso3 }: { iso3: string }) {
  const { data, isPending } = usePeople(iso3);
  return (
    <section aria-label="People in the news">
      <h3>In the news this week</h3>
      {!data && <p className="muted">{isPending ? "Loading people" : "People could not be loaded."}</p>}
      {data?.length === 0 && <p className="muted">No one has been named in the last 7 days.</p>}
      {data && data.length > 0 && (
        <PeopleList iso3={iso3} people={data.map((p) => ({ name: p.name, count: p.stories }))} unit={["story", "stories"]} />
      )}
    </section>
  );
}
