import { SECTIONS } from "../state";
import { LESSONS } from "./lessons";

const words = (l: (typeof LESSONS)[number]) => l.body.join(" ").split(/\s+/).length;

test("ids are unique and levels only go up", () => {
  expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
  const levels = LESSONS.map((l) => ["beginner", "intermediate", "advanced"].indexOf(l.level));
  expect(levels).toEqual([...levels].sort());
});

test("the first lesson names all eight building blocks", () => {
  const text = LESSONS[0].body.join(" ").toLowerCase();
  for (const word of ["geography", "political power", "economics", "security", "resources", "technology", "history", "relationships"]) {
    expect(text).toContain(word);
  }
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
