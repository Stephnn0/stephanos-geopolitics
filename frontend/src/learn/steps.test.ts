import { LESSONS } from "./lessons";
import { LEVELS, nextStep, STEPS, stepsOf, UNITS } from "./steps";

test("every lesson is on the path once, at its own level", () => {
  const lessons = STEPS.filter((s) => s.kind === "lesson");
  expect(lessons.map((s) => s.id).sort()).toEqual(LESSONS.map((l) => l.id).sort());
  for (const s of lessons) expect(s.level).toBe(LESSONS.find((l) => l.id === s.id)!.level);
});

test("every feature is on the path", () => {
  const places = STEPS.flatMap((s) => (s.kind === "tool" ? [Object.values(s.open).join(" ")] : []));
  for (const place of ["history", "monitor latest", "monitor countries", "world pair", "world compare", "world straits", "world overview", "notebook analyses", "notebook forecasts"]) {
    expect(places).toContain(place);
  }
});

test("ids are unique, and levels run from beginner to advanced", () => {
  expect(new Set(STEPS.map((s) => s.id)).size).toBe(STEPS.length);
  const order = UNITS.map((u) => LEVELS.findIndex((l) => l.key === u.level));
  expect(order).toEqual([...order].sort());
});

test("a filter keeps one level", () => {
  expect(stepsOf("all")).toEqual(STEPS);
  expect(new Set(stepsOf("advanced").map((s) => s.level))).toEqual(new Set(["advanced"]));
});

test("the next step is the first one not done", () => {
  const [a, b, c] = STEPS;
  expect(nextStep(STEPS, [])).toBe(a);
  expect(nextStep(STEPS, [a.id, c.id])).toBe(b);
  expect(nextStep(STEPS, STEPS.map((s) => s.id))).toBeNull();
});
