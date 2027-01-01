import { colorAt, RAMP, type Row, rankFills, shareOf, within } from "./ranking";

const row = (iso3: string, value: number, rank: number): Row => ({ iso3, iso2: "", name: iso3, value, rank, year: 2024 });
const rows = [row("USA", 100, 1), row("FRA", 10, 2), row("TUV", 0, 3)];

test("the first gets the lightest color, the last the darkest, and every color is used", () => {
  expect([colorAt(1, 190), colorAt(190, 190)]).toEqual([RAMP[6], RAMP[0]]);
  expect(new Set(Array.from({ length: 190 }, (_, i) => colorAt(i + 1, 190))).size).toBe(RAMP.length);
  expect(colorAt(1, 1)).toBe(RAMP[0]);
});

test("filters leave fewer countries, with the same color as before", () => {
  const some = within(rows, new Set(["FRA", "DEU"]));
  expect(some.map((r) => r.iso3)).toEqual(["FRA"]);
  expect(rankFills(some, 3).get("FRA")).toBe(rankFills(rows, 3).get("FRA"));
  expect(within(rows, null)).toBe(rows);
});

test("bars start at zero, or at the lowest score when scores go below it", () => {
  expect(rows.map((r) => shareOf(r.value, rows))).toEqual([1, 0.1, 0]);
  const scores = [row("A", 2, 1), row("B", 0, 2), row("C", -2, 3)];
  expect(scores.map((r) => shareOf(r.value, scores))).toEqual([1, 0.5, 0]);
});
