import { BANDS, NO_DATA, colorFor } from "./colors";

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
