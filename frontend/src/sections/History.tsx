import { useEffect, useState } from "react";
import { COLORS, type LoadedMap, type MapInfo, sizeText, useAtlas, useMap } from "../history/atlas";
import { type Chosen, WorldMap } from "../history/WorldMap";
import { BackIcon, NextIcon, PauseIcon, PlayIcon } from "../icons";
import { Loading } from "../panels/Loading";
import { SourceLink } from "../panels/SourceLink";

const START = "100"; // Rome and Han: the first map with empires across the Old World
const STEP_MS = 2500;
const SOURCE_URL: Record<string, string> = {
  "historical-basemaps": "https://github.com/aourednik/historical-basemaps",
  "CShapes 2.0": "https://icr.ethz.ch/data/cshapes/",
};

export function History() {
  const atlas = useAtlas();
  return (
    <main className="history">
      {atlas.isError ? (
        <Failed retry={atlas.refetch} />
      ) : !atlas.data ? (
        <Loading label="Loading maps" rows={6} />
      ) : (
        <Viewer maps={atlas.data.maps} viewBox={atlas.data.viewBox} />
      )}
    </main>
  );
}

const Failed = ({ retry }: { retry: () => void }) => (
  <p className="history-failed">
    This map could not be loaded. <button className="more" onClick={() => retry()}>Try again</button>
  </p>
);

function Viewer({ maps, viewBox }: { maps: MapInfo[]; viewBox: number[] }) {
  const last = maps.length - 1;
  const [index, setIndex] = useState(() => Math.max(0, maps.findIndex((m) => m.id === START)));
  const [playing, setPlaying] = useState(false);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const loaded = useMap(maps, index);
  const map = loaded.data;

  // Wait for the map to arrive before counting down to the next one.
  const ready = !loaded.isPlaceholderData && !!map;
  useEffect(() => {
    if (!playing || !ready) return;
    if (index === last) return setPlaying(false);
    const timer = setTimeout(() => setIndex(index + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, ready, index, last]);

  const go = (to: number) => {
    setPlaying(false);
    setIndex(to);
  };
  const play = () => {
    if (index === last) setIndex(0);
    setPlaying(!playing);
  };

  return (
    <>
      <div className="timeline">
        <button aria-label={playing ? "Pause" : "Play"} onClick={play}>{playing ? <PauseIcon /> : <PlayIcon />}</button>
        <button aria-label="Earlier map" disabled={index === 0} onClick={() => go(index - 1)}><BackIcon /></button>
        <input
          type="range" min={0} max={last} value={index} aria-label="Year" aria-valuetext={maps[index].label}
          onChange={(e) => go(Number(e.target.value))}
        />
        <button aria-label="Later map" disabled={index === last} onClick={() => go(index + 1)}><NextIcon /></button>
        <output>{maps[index].label}</output>
      </div>
      {loaded.isError ? (
        <Failed retry={loaded.refetch} />
      ) : !map ? (
        <Loading label="Loading map" rows={6} />
      ) : (
        <>
          <WorldMap map={map} viewBox={viewBox} chosen={chosen} onChoose={setChosen} />
          <Story map={map} maps={maps} chosen={chosen} onChoose={setChosen} onGo={(id) => go(maps.findIndex((m) => m.id === id))} />
        </>
      )}
    </>
  );
}

type StoryProps = {
  map: LoadedMap; maps: MapInfo[]; chosen: Chosen | null;
  onChoose: (c: Chosen | null) => void; onGo: (id: string) => void;
};

function Story({ map, maps, chosen, onChoose, onGo }: StoryProps) {
  return (
    <div className="story">
      <section aria-live="polite">
        <h2>{map.title}</h2>
        <p>{map.text}</p>
      </section>
      {chosen && <Detail map={map} maps={maps} chosen={chosen} onClose={() => onChoose(null)} onGo={onGo} />}
      <section>
        <h3>Leading powers</h3>
        <ul className="powers">
          {map.powers.map((p) => (
            <li key={p.name}>
              <button aria-pressed={chosen?.line === p.line} onClick={() => onChoose({ name: p.name, ruler: p.name, line: p.line })}>
                <i style={{ background: COLORS[p.color] }} />
                <span>{p.name}</span>
                <span className="number">{sizeText(p.area)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <footer>
        {map.note && <p>{map.note}</p>}
        <p>Sizes are measured from the drawn borders. Source: <SourceLink url={SOURCE_URL[map.source] ?? ""}>{map.source}</SourceLink></p>
      </footer>
    </div>
  );
}

type DetailProps = { map: LoadedMap; maps: MapInfo[]; chosen: Chosen; onClose: () => void; onGo: (id: string) => void };

/** The clicked territory; for a leading power, its size on every map it appears on. */
function Detail({ map, maps, chosen, onClose, onGo }: DetailProps) {
  const now = map.powers.find((p) => p.line === chosen.line);
  // A colony keeps its own name; a followed power takes the name it has on this map.
  const colony = chosen.name !== chosen.ruler && map.shapes.some((s) => s.name === chosen.name && s.ruler === chosen.ruler);
  const name = (colony ? chosen.name : (now?.name ?? chosen.ruler)) ?? "Unlabelled area";
  const found = maps.flatMap((m) => m.powers.filter((p) => p.line === chosen.line).map((p) => ({ map: m, power: p })));
  const most = Math.max(...found.map((f) => f.power.area));
  return (
    <section className="chosen-power" aria-label={name}>
      <header>
        <h3>{name}</h3>
        <button className="more" onClick={onClose}>Clear</button>
      </header>
      {!chosen.ruler && <p>The source has no name for this area. People lived here, but the map does not say who.</p>}
      {colony && <p>Ruled by {now?.name ?? chosen.ruler}</p>}
      {chosen.line && !now && <p>Not a leading power on this map.</p>}
      {found.length > 1 && (
        <>
          <h4>{chosen.line} over time</h4>
          <ul className="growth">
            {found.map(({ map: m, power }) => (
              <li key={m.id}>
                <button aria-current={m.id === map.id ? "true" : undefined} onClick={() => onGo(m.id)}>
                  <span>{m.label}</span>
                  <span className="bar"><i style={{ width: `${(100 * power.area) / most}%`, background: COLORS[power.color] }} /></span>
                  <span className="number">{sizeText(power.area)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
