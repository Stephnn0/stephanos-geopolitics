/** The path: the eight building blocks, each with things to learn and tools to use. */
import type { ReactNode } from "react";
import { type BlockKey, BLOCKS } from "../blocks";
import { PathIcon, TargetIcon } from "../icons";
import type { Kind, Place } from "../state";
import { type Level, LESSONS } from "./lessons";

export const LEVELS: { key: Level; label: string }[] = [
  { key: "beginner", label: "Beginner" },
  { key: "intermediate", label: "Medium" },
  { key: "advanced", label: "Advanced" },
];

type Tool = { kind: "tool"; id: string; title: string; about: string; open: Place };
export type Step = ({ kind: "lesson"; id: string; title: string; about: string } | Tool) & { level: Level };
export type Unit = { key: BlockKey | "start" | "practice"; title: string; about: string; Icon: () => ReactNode; steps: Step[] };

const lesson = (id: string): Step => {
  const { level, title, body } = LESSONS.find((l) => l.id === id)!;
  return { kind: "lesson", id, level, title, about: body[0].match(/^.+?[.?!](?=\s|$)/)?.[0] ?? body[0] };
};
const tool = (level: Level, id: string, title: string, about: string, open: Place): Step => ({
  kind: "tool", id: `tool:${id}`, level, title, about, open,
});

const ranking = (metric: string): Place => ({ section: "world", worldView: "rankings", metric });

const STEPS_OF: Record<BlockKey, Step[]> = {
  geography: [
    lesson("geography"),
    tool("beginner", "rank-population", "Rank countries by people", "All countries from most people to fewest. Switch the figure to compare their size.", ranking("population")),
    lesson("sea-and-land-power"),
  ],
  power: [
    lesson("states"),
    lesson("kinds-of-government"),
    tool("beginner", "rank-voice", "See who has a say", "Where people can choose their government, and where they cannot.", ranking("voice")),
  ],
  economics: [
    tool("beginner", "rank-gdp", "Rank the world's economies", "By total size, per person, or by how much they trade.", ranking("gdp")),
    lesson("measuring-power"),
    tool("intermediate", "compare", "Compare countries", "Up to four side by side: economy, military, stability and more.", { section: "world", worldView: "compare" }),
    lesson("sanctions"),
    tool("intermediate", "sanctions", "Look up US sanctions", "Russia opens as an example. Its sanctions are near the end of the panel, as for every country.", { section: "monitor", selected: "RUS" }),
    lesson("weaponized-interdependence"),
  ],
  security: [
    lesson("tension-score"),
    tool("beginner", "guide", "See what the numbers mean", "Good and bad news, the counts, and the four levels of tension.", { section: "monitor", todayView: "guide" }),
    tool("beginner", "countries", "Find the busiest countries", "The top five for good news, bad news and both, then every country by continent. Tap one for its details.", { section: "monitor", todayView: "countries" }),
    lesson("alliances-deterrence"),
    lesson("country-risk"),
    tool("intermediate", "risk", "See where fighting is likely", "A monthly conflict forecast, and an index of global risk since 1985.", { section: "world", worldView: "overview" }),
    lesson("indicators"),
    tool("advanced", "watch", "Set your own alerts", "Open a country, press Watch, and add a signpost. The app tells you when it is crossed, and your watchlist is here.", { section: "notebook", notebookView: "watchlist" }),
  ],
  resources: [
    tool("beginner", "rank-rents", "See who lives off resources", "How much of each economy comes from oil, gas, minerals and forests.", ranking("rents")),
    lesson("critical-minerals"),
    lesson("energy-chokepoints"),
    tool("intermediate", "straits", "Check straits and canals", "How many ships usually pass, and what bad news there is close by.", { section: "world", worldView: "straits" }),
    tool("intermediate", "rank-energy", "See who must buy energy", "The share of its energy each country buys from abroad. Below zero, it sells.", ranking("energy-imports")),
  ],
  technology: [
    tool("beginner", "rank-internet", "See who is online", "The share of people in each country who use the internet.", ranking("internet")),
    lesson("technology-power"),
    tool("intermediate", "rank-research", "See who invests in research", "Research spending. You can switch to patents or high-tech exports.", ranking("research")),
  ],
  history: [
    lesson("how-countries-began"),
    tool("beginner", "history", "Watch 5,000 years of borders", "Twenty world maps, from 3000 BC to 2019. Press play and see empires come and go.", { section: "history" }),
    lesson("critical-geopolitics"),
  ],
  relations: [
    lesson("reading-events"),
    tool("beginner", "latest", "See the latest events", "What was just reported, who was involved, and a link to the source.", { section: "monitor", todayView: "latest" }),
    tool("beginner", "sources", "See who reports the news", "The websites and reporters behind the events, and who appears most.", { section: "world", worldView: "sources" }),
    lesson("talk-and-action"),
    tool("intermediate", "pair", "Put two countries together", "See how any two countries get along, from the news and from their UN votes.", { section: "world", worldView: "pair" }),
  ],
};

export const UNITS: Unit[] = [
  {
    key: "start",
    title: "The big picture",
    about: "What geopolitics is made of, and what that looks like in one country.",
    Icon: PathIcon,
    steps: [
      lesson("what-is-geopolitics"),
      tool("beginner", "pages", "Open any country", "Its government, its top politicians, how it was founded, and all eight blocks on one page.", { section: "countries" }),
    ],
  },
  ...BLOCKS.map(({ key, label, about, Icon }) => ({ key, title: label, about, Icon, steps: STEPS_OF[key] })),
  {
    key: "practice",
    title: "Put it together",
    about: "Use all eight blocks to explain what happened and judge what comes next.",
    Icon: TargetIcon,
    steps: [
      lesson("competing-hypotheses"),
      tool("advanced", "analyses", "Test rival explanations", "Write down explanations, add evidence, and see which one it contradicts least.", { section: "notebook", notebookView: "analyses" }),
      lesson("probability-words"),
      lesson("forecasting"),
      tool("advanced", "forecasts", "Write a forecast", "Give it a date and a chance. When you know the answer, you get a score.", { section: "notebook", notebookView: "forecasts" }),
    ],
  },
];

export const STEPS: Step[] = UNITS.flatMap((u) => u.steps);

const shown = (level: Level | "all", kind: Kind) => (s: Step) =>
  (level === "all" || s.level === level) && (kind === "all" || s.kind === kind);

export const stepsOf = (level: Level | "all", kind: Kind = "all"): Step[] => STEPS.filter(shown(level, kind));

/** The blocks that still have something to show. */
export const unitsOf = (level: Level | "all", kind: Kind): Unit[] =>
  UNITS.map((u) => ({ ...u, steps: u.steps.filter(shown(level, kind)) })).filter((u) => u.steps.length > 0);

export const nextStep = (steps: Step[], done: string[]): Step | null => steps.find((s) => !done.includes(s.id)) ?? null;
