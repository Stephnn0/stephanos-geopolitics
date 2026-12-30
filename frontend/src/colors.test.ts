import { LEVELS, NO_DATA, colorFor, levelOf, needsDarkText } from "./colors";

test("no data has its own colour, and zero is not no data", () => {
  expect(colorFor(null)).toBe(NO_DATA);
  expect(colorFor(0)).toBe(LEVELS[0].color);
  expect(LEVELS.map((b) => b.color)).not.toContain(NO_DATA);
});

test("four levels, each starting at its lower bound", () => {
  expect([0, 9.9, 10, 19.9, 20, 34.9, 35, 100].map((s) => levelOf(s).label)).toEqual([
    "Low", "Low", "Moderate", "Moderate", "High", "High", "Very high", "Very high",
  ]);
});

test("a level never disagrees with the rounded number beside it", () => {
  expect(levelOf(Math.round(19.6)).label).toBe("High"); // shown as 20
});

test("the number on a level can always be read", () => {
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const level of LEVELS) {
    const text = needsDarkText(level.from) ? "#0d1826" : "#ffffff"; // as in .score, styles.css
    const [a, b] = [light(text), light(level.color)].sort((x, y) => y - x);
    expect((a + 0.05) / (b + 0.05), level.label).toBeGreaterThanOrEqual(4.5);
  }
});

test("more tension is brighter, so the worst stands out on the dark page", () => {
  const brightness = LEVELS.map(({ color }) => [1, 3, 5].reduce((sum, i) => sum + parseInt(color.slice(i, i + 2), 16), 0));
  expect(brightness).toEqual([...brightness].sort((a, b) => a - b));
});
