/** The path: every lesson and every tool, in the order that teaches them best. */
import type { Place } from "../state";
import { type Level, LESSONS } from "./lessons";

export const LEVELS: { key: Level; label: string; about: string }[] = [
  { key: "beginner", label: "Beginner", about: "The players, the map, and how to read the news." },
  { key: "intermediate", label: "Medium", about: "How power, pressure and risk work." },
  { key: "advanced", label: "Advanced", about: "The methods analysts use, and where they fail." },
];

type Tool = { kind: "tool"; id: string; title: string; about: string; open: Place };
export type Step = ({ kind: "lesson"; id: string; title: string; about: string } | Tool) & { level: Level };
export type Unit = { level: Level; title: string; steps: Step[] };

const lesson = (id: string): Step => {
  const { level, title, body } = LESSONS.find((l) => l.id === id)!;
  return { kind: "lesson", id, level, title, about: body[0].match(/^.+?[.?!](?=\s|$)/)?.[0] ?? body[0] };
};
const tool = (level: Level, id: string, title: string, about: string, open: Place): Step => ({
  kind: "tool", id: `tool:${id}`, level, title, about, open,
});

export const UNITS: Unit[] = [
  {
    level: "beginner",
    title: "Know the players",
    steps: [
      lesson("what-is-geopolitics"),
      lesson("states"),
      tool("beginner", "history", "Watch 5,000 years of borders", "Twenty world maps, from 3000 BC to 2019. Press play and see empires come and go.", { section: "history" }),
      lesson("geography"),
    ],
  },
  {
    level: "beginner",
    title: "Read the news",
    steps: [
      lesson("reading-events"),
      tool("beginner", "latest", "See the latest events", "What was just reported, who was involved, and a link to the source.", { section: "monitor", todayView: "latest" }),
      lesson("talk-and-action"),
      lesson("tension-score"),
      tool("beginner", "countries", "Find the busiest countries", "Every country by continent, with the most conflict news first. Tap one for its details.", { section: "monitor", todayView: "countries" }),
    ],
  },
  {
    level: "intermediate",
    title: "Power and alliances",
    steps: [
      lesson("sea-and-land-power"),
      lesson("alliances-deterrence"),
      tool("intermediate", "pair", "Put two countries together", "See how any two countries get along, from the news and from their UN votes.", { section: "world", worldView: "pair" }),
      lesson("measuring-power"),
      tool("intermediate", "compare", "Compare countries", "Up to four side by side: economy, military, stability and more.", { section: "world", worldView: "compare" }),
    ],
  },
  {
    level: "intermediate",
    title: "Pressure and risk",
    steps: [
      lesson("sanctions"),
      tool("intermediate", "sanctions", "Look up US sanctions", "Russia opens as an example. Its sanctions are near the end of the panel, as for every country.", { section: "monitor", selected: "RUS" }),
      lesson("energy-chokepoints"),
      tool("intermediate", "straits", "Check straits and canals", "How many ships usually pass, and what conflict news there is close by.", { section: "world", worldView: "straits" }),
      lesson("country-risk"),
      tool("intermediate", "risk", "See where fighting is likely", "A monthly conflict forecast, and an index of global risk since 1985.", { section: "world", worldView: "overview" }),
    ],
  },
  {
    level: "advanced",
    title: "Think like an analyst",
    steps: [
      lesson("competing-hypotheses"),
      tool("advanced", "analyses", "Test rival explanations", "Write down explanations, add evidence, and see which one it contradicts least.", { section: "notebook", notebookView: "analyses" }),
      lesson("indicators"),
      tool("advanced", "watch", "Set your own alerts", "Open a country, press Watch, and add a signpost. The app tells you when it is crossed.", { section: "monitor", todayView: "countries" }),
    ],
  },
  {
    level: "advanced",
    title: "Make forecasts",
    steps: [
      lesson("probability-words"),
      lesson("forecasting"),
      tool("advanced", "forecasts", "Write a forecast", "Give it a date and a chance. When you know the answer, you get a score.", { section: "notebook", notebookView: "forecasts" }),
    ],
  },
  {
    level: "advanced",
    title: "Question the story",
    steps: [lesson("weaponized-interdependence"), lesson("critical-geopolitics")],
  },
];

export const STEPS: Step[] = UNITS.flatMap((u) => u.steps);

export const stepsOf = (level: Level | "all"): Step[] => STEPS.filter((s) => level === "all" || s.level === level);

export const nextStep = (steps: Step[], done: string[]): Step | null => steps.find((s) => !done.includes(s.id)) ?? null;
