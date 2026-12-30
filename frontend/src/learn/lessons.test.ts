import { SECTIONS } from "../state";
import { LESSONS } from "./lessons";

const words = (l: (typeof LESSONS)[number]) => l.body.join(" ").split(/\s+/).length;

test("eighteen lessons, six at each level, in order", () => {
  expect(new Set(LESSONS.map((l) => l.id)).size).toBe(18);
  expect(LESSONS.map((l) => l.level)).toEqual(
    ["beginner", "intermediate", "advanced"].flatMap((level) => Array(6).fill(level)),
  );
});

test("each is short and names a source that can be opened", () => {
  expect(LESSONS.length).toBeGreaterThan(0);
  for (const l of LESSONS) {
    expect(words(l), l.id).toBeGreaterThanOrEqual(120);
    expect(words(l), l.id).toBeLessThanOrEqual(350);
    expect(l.sources.length, l.id).toBeGreaterThan(0);
    for (const s of l.sources) expect(s.url, l.id).toMatch(/^https:\/\//);
  }
});

test("each points at a screen that exists", () => {
  expect(LESSONS.length).toBeGreaterThan(0);
  const sections = SECTIONS.map((s) => s.key);
  for (const l of LESSONS) expect(sections, l.id).toContain(l.tryIt.section);
});
