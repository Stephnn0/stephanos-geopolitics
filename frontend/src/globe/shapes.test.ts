import { source } from "./fixture";
import { geoArea, geoContains } from "d3-geo";
import { paint, readLands } from "./shapes";

const lands = readLands(source);
const land = (iso3: string) => lands.find((l) => l.iso3 === iso3)!;

test("every country of the map is read, with its name on its mainland", () => {
  expect(lands).toHaveLength(source.features.length);
  const [lon, lat] = land("FRA").middle; // not pulled towards Corsica
  expect([Math.round(lon), Math.round(lat)]).toEqual([2, 47]);
  expect(geoContains(land("USA").shape, land("USA").middle)).toBe(true);
  expect(land("RUS").size).toBeGreaterThan(land("FRA").size);
  expect(land("VAT").size).toBeLessThan(0.001);
});

test("no country is read inside out, as everything but itself", () => {
  expect(Math.max(...lands.map((l) => l.size))).toBeLessThan(1);
});

test("the cap reaches all of a country, islands included", () => {
  expect(land("USA").cap.radius).toBeGreaterThan(land("USA").size / 2);
  expect(land("RUS").cap.radius).toBeLessThan(Math.PI / 2);
});

test("neighbours never share a color, and every color is used about as often", () => {
  const colors = paint(lands, 8);
  for (const [a, b] of [["FRA", "DEU"], ["FRA", "ESP"], ["USA", "CAN"], ["USA", "MEX"], ["IND", "PAK"], ["CHN", "RUS"], ["CHN", "MNG"], ["KEN", "ETH"], ["ZAF", "LSO"], ["ITA", "VAT"], ["BRA", "ARG"]]) {
    expect(colors.get(a), `${a} ${b}`).toBeTypeOf("number");
    expect(colors.get(a), `${a} ${b}`).not.toBe(colors.get(b));
  }
  const used = Map.groupBy(colors.values(), (c) => c);
  expect([...used.keys()].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  expect(Math.max(...[...used.values()].map((u) => u.length))).toBeLessThan(40);
  expect(paint(lands, 8)).toEqual(colors); // the same colors every time
});

test("the coarse outlines have far fewer points, and none is inside out", () => {
  const points = (shape: unknown): number => (Array.isArray(shape) ? (typeof shape[0] === "number" ? 1 : shape.reduce((n: number, s) => n + points(s), 0)) : 0);
  const all = lands.reduce((n, l) => n + points(l.shape.coordinates), 0);
  const coarse = lands.reduce((n, l) => n + points(l.coarse.coordinates), 0);
  expect(coarse).toBeLessThan(all / 2);
  for (const l of lands) expect(geoArea(l.coarse), l.iso3).toBeLessThan(1);
  expect(geoArea(land("FRA").coarse) / geoArea(land("FRA").shape)).toBeCloseTo(1, 1);
});
