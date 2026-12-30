import type { CountryScore } from "../api";
import { CountryList } from "../panels/CountryList";
import { CountryPanel } from "../panels/CountryPanel";
import { Guide } from "../panels/Guide";
import { Sidebar } from "../panels/Sidebar";
import { useFeed } from "../queries";
import { useTracker } from "../state";

/** Today's news: latest events, countries by continent, and the open country. */
export function Monitor({ countries, covered }: { countries: CountryScore[] | undefined; covered: boolean }) {
  const { selected, todayView } = useTracker();
  const feed = useFeed();
  const name = countries?.find((c) => c.iso3 === selected)?.name;
  return (
    <>
      <div className="content" inert={covered}>
        {todayView === "latest" && <Sidebar feed={feed.data} />}
        {todayView === "guide" && <Guide countries={countries ?? []} />}
        {todayView === "countries" && <CountryList countries={countries} />}
      </div>
      {selected && <CountryPanel iso3={selected} name={name ?? selected} />}
    </>
  );
}
