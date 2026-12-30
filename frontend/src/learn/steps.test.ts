import { BLOCKS } from "../blocks";
import { LESSONS } from "./lessons";
import { nextStep, STEPS, stepsOf, UNITS } from "./steps";

test("the path is made of the eight building blocks, between an introduction and practice", () => {
  expect(UNITS.map((u) => u.key)).toEqual(["start", ...BLOCKS.map((b) => b.key), "practice"]);
});

test("every block has something to learn and something to use", () => {
  for (const u of UNITS) {
    expect(u.steps.some((s) => s.kind === "lesson"), u.key).toBe(true);
    expect(u.steps.some((s) => s.kind === "tool"), u.key).toBe(true);
  }
});

test("every lesson is on the path once, at its own level", () => {
  const lessons = STEPS.filter((s) => s.kind === "lesson");
  expect(lessons.map((s) => s.id).sort()).toEqual(LESSONS.map((l) => l.id).sort());
  for (const s of lessons) expect(s.level).toBe(LESSONS.find((l) => l.id === s.id)!.level);
});

test("every feature is on the path", () => {
  const places = STEPS.flatMap((s) => (s.kind === "tool" ? [Object.values(s.open).join(" ")] : []));
  for (const place of ["countries", "history", "monitor latest", "monitor countries", "monitor guide", "world pair", "world compare", "world straits", "world overview", "world sources", "notebook watchlist", "notebook analyses", "notebook forecasts"]) {
    expect(places).toContain(place);
  }
  expect(places.filter((p) => p.startsWith("world rankings")).length).toBeGreaterThan(3);
});

test("ids are unique, and inside a block the levels go up", () => {
  expect(new Set(STEPS.map((s) => s.id)).size).toBe(STEPS.length);
  const rank = { beginner: 0, intermediate: 1, advanced: 2 };
  for (const u of UNITS) {
    const levels = u.steps.map((s) => rank[s.level]);
    expect(levels, u.key).toEqual([...levels].sort());
  }
});

test("filters combine a level with lessons or tools", () => {
  expect(stepsOf("all", "all")).toEqual(STEPS);
  const some = stepsOf("advanced", "tool");
  expect(some.length).toBeGreaterThan(0);
  expect(some.every((s) => s.level === "advanced" && s.kind === "tool")).toBe(true);
});

test("the next step is the first one not done", () => {
  const [a, b, c] = STEPS;
  expect(nextStep(STEPS, [])).toBe(a);
  expect(nextStep(STEPS, [a.id, c.id])).toBe(b);
  expect(nextStep(STEPS, STEPS.map((s) => s.id))).toBeNull();
});
