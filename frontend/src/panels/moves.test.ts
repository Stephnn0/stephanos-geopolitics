import { biggestMoves, hoursNeeded } from "./moves";

const c = (iso3: string, change: number | null, events = 100) => ({ iso3, name: iso3, score: 20, change, events });

test("largest absolute change first, thinly covered and unknown ones left out", () => {
  const rows = [c("A", 3), c("B", -9), c("C", null), c("D", 50, 29), c("E", 5, 30), c("F", 0)];
  expect(biggestMoves(rows).map((r) => r.iso3)).toEqual(["B", "E", "A"]);
  expect(biggestMoves(Array.from({ length: 20 }, (_, i) => c(`${i}`, i + 1)))).toHaveLength(10);
});

test("hours of history still needed to compare two windows", () => {
  expect(hoursNeeded("24h", 40)).toBe(8);
  expect(hoursNeeded("24h", 47.2)).toBe(0); // the backend allows an hour of slack
  expect(hoursNeeded("7d", 48)).toBe(288);
});
