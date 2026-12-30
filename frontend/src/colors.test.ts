import { BANDS, NO_DATA, colorFor, needsDarkText } from "./colors";

test("no data has its own colour, and zero is not no data", () => {
  expect(colorFor(null)).toBe(NO_DATA);
  expect(colorFor(0)).toBe(BANDS[0].color);
  expect(BANDS.map((b) => b.color)).not.toContain(NO_DATA);
});

test("a band starts at its lower bound and the last one is open", () => {
  expect(colorFor(14.9)).toBe(BANDS[0].color);
  expect(colorFor(15)).toBe(BANDS[1].color);
  expect(colorFor(59.9)).toBe(BANDS[3].color);
  expect(colorFor(60)).toBe(BANDS[4].color);
  expect(colorFor(100)).toBe(BANDS[4].color);
});

test("the number on a band can always be read", () => {
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const band of BANDS) {
    const text = needsDarkText(band.from) ? "#22313a" : "#ffffff"; // --ink and --page in styles.css
    const [a, b] = [light(text), light(band.color)].sort((x, y) => y - x);
    expect((a + 0.05) / (b + 0.05), band.label).toBeGreaterThanOrEqual(4.5);
  }
});
