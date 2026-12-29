import type { CountryScore } from "../api";
import { CountryList } from "../panels/CountryList";
import { CountryPanel } from "../panels/CountryPanel";
import { Sidebar } from "../panels/Sidebar";
import { useFeed } from "../queries";
import { useTracker } from "../state";

/** Today's news: latest events, countries by continent, and the open country. */
export function Monitor({ countries, covered }: { countries: CountryScore[] | undefined; covered: boolean }) {
  const { selected } = useTracker();
  const feed = useFeed();
  const name = countries?.find((c) => c.iso3 === selected)?.name;
  return (
    <>
      <div className="content" inert={covered}>
        <Sidebar feed={feed.data} />
        <CountryList countries={countries} />
      </div>
      {selected && <CountryPanel iso3={selected} name={name ?? selected} />}
    </>
  );
}
