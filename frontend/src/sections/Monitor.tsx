import type { CountryScore } from "../api";
import { CountryList } from "../panels/CountryList";
import { CountryPanel } from "../panels/CountryPanel";
import { Sidebar } from "../panels/Sidebar";
import { UnusualToday } from "../panels/UnusualToday";
import { Watchlist } from "../panels/Watchlist";
import { useFeed, useUnusual } from "../queries";
import { useTracker } from "../state";

/** Today's news: latest events, countries by continent, and the open country. */
export function Monitor({ countries, covered }: { countries: CountryScore[] | undefined; covered: boolean }) {
  const { selected } = useTracker();
  const feed = useFeed();
  const unusual = useUnusual();
  const name = countries?.find((c) => c.iso3 === selected)?.name;
  return (
    <>
      <div className="content" inert={covered}>
        <Sidebar feed={feed.data} />
        <CountryList countries={countries}>
          <Watchlist countries={countries ?? []} />
          <UnusualToday data={unusual.data} />
        </CountryList>
      </div>
      {selected && <CountryPanel iso3={selected} name={name ?? selected} />}
    </>
  );
}
