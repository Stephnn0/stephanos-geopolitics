import type { ReactNode } from "react";
import type { CountryScore, Status, Window } from "../api";
import { CountryPage } from "../country/CountryPage";
import { Flag } from "../flags";
import { Globe } from "../globe/Globe";
import { ClockIcon, FrownIcon, ListIcon, NewsIcon, QuestionIcon, SmileIcon } from "../icons";
import { CountryList } from "../panels/CountryList";
import { CountryPanel } from "../panels/CountryPanel";
import { Guide } from "../panels/Guide";
import { WINDOW_LABEL } from "../panels/labels";
import { Modal } from "../panels/Modal";
import { Sidebar } from "../panels/Sidebar";
import { Pulse } from "../panels/Pulse";
import { TopList } from "../panels/TopList";
import { useFeed } from "../queries";
import { type Panel, useTracker } from "../state";

type PanelInfo = { key: Panel; label: string; title: string; icon: () => ReactNode; mood?: "good" | "bad"; wide?: boolean };

/** The buttons beside the globe, in order, and the title of what each opens. */
const PANELS: PanelInfo[] = [
  { key: "good", label: "Good news", title: "Most good news", icon: SmileIcon, mood: "good" },
  { key: "bad", label: "Bad news", title: "Most bad news", icon: FrownIcon, mood: "bad" },
  { key: "most", label: "Most news", title: "Most news overall", icon: NewsIcon },
  { key: "countries", label: "All countries", title: "All countries", icon: ListIcon, wide: true },
  { key: "latest", label: "Latest events", title: "Latest events", icon: ClockIcon, wide: true },
  { key: "guide", label: "Explained", title: "What the numbers mean", icon: QuestionIcon },
];
const WINDOWS = Object.keys(WINDOW_LABEL) as Window[];

type Props = { countries: CountryScore[] | undefined; status?: Status };

/** The globe, with today's news on the left and the lists one button away. Everything opens over it. */
export function Home({ countries, status }: Props) {
  const { page, closePage, panel, setPanel, selected, select } = useTracker();
  const about = (iso3: string) => {
    const country = countries?.find((c) => c.iso3 === iso3);
    return { title: country?.name ?? iso3, mark: country && <Flag iso2={country.iso2} /> };
  };
  const open = PANELS.find((p) => p.key === panel);
  const timed = open && open.key !== "latest" && open.key !== "guide";
  return (
    <>
      <div className="content" inert={!!open || !!selected || !!page}>
        <Globe countries={countries ?? []}>
          <Pulse countries={countries} status={status} />
          <div className="globe-buttons" role="group" aria-label="News">
            {PANELS.map(({ key, label, icon: Icon, mood }) => (
              <button key={key} data-mood={mood} aria-haspopup="dialog" onClick={() => setPanel(key)}>
                <Icon />
                {label}
              </button>
            ))}
          </div>
        </Globe>
      </div>
      {open && (
        <Modal
          key={open.key} title={open.title} wide={open.wide} covered={!!selected || !!page}
          tools={timed && <Period />} onClose={() => setPanel(null)}
        >
          {open.key === "countries" ? <CountryList countries={countries} />
            : open.key === "latest" ? <Latest />
            : open.key === "guide" ? <Guide countries={countries ?? []} />
            : <TopList by={open.key} countries={countries} />}
        </Modal>
      )}
      {selected && (
        <Modal key="news" {...about(selected)} wide covered={!!page} onClose={() => select(null)}>
          <CountryPanel iso3={selected} />
        </Modal>
      )}
      {page && (
        <Modal key="page" {...about(page)} wide onClose={closePage}>
          <CountryPage iso3={page} countries={countries ?? []} />
        </Modal>
      )}
    </>
  );
}

function Period() {
  const { window, setWindow } = useTracker();
  return (
    <div className="segments" role="group" aria-label="News from the last">
      {WINDOWS.map((w) => (
        <button key={w} aria-pressed={window === w} onClick={() => setWindow(w)}>{WINDOW_LABEL[w]}</button>
      ))}
    </div>
  );
}

/** Asks for the events only once they are wanted. */
function Latest() {
  return <Sidebar feed={useFeed().data} />;
}
