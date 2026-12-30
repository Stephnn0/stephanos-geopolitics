import { usePeople } from "../queries";

/** Who the newest stories about a country name. Kept from the day this was added. */
export function PeopleNow({ iso3 }: { iso3: string }) {
  const { data, isPending } = usePeople(iso3);
  return (
    <section aria-label="People in the news">
      <h3>People in the news</h3>
      {!data && <p className="muted">{isPending ? "Loading people" : "People could not be loaded."}</p>}
      {data?.length === 0 && <p className="muted">No one has been named in the last 7 days.</p>}
      {data && data.length > 0 && (
        <>
          <ol className="people">
            {data.map((p) => (
              <li key={p.name}>
                <span>{p.name}</span>
                <small>{p.stories === 1 ? "1 story" : `${p.stories.toLocaleString()} stories`}</small>
              </li>
            ))}
          </ol>
          <p className="muted note">Named in stories about this country in the last 7 days. Some are only mentioned.</p>
        </>
      )}
    </section>
  );
}
