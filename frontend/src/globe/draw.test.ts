import { source } from "./fixture";
import { placeNames } from "./draw";
import { readLands } from "./shapes";
import { projectionOf } from "./view";

const lands = readLands(source).sort((a, b) => b.size - a.size);
const names = (lon: number, lat: number, zoom: number) => {
  const view = { lon, lat, zoom };
  return placeNames(lands, view, projectionOf(view, 300, 800, 700), (t) => t.length * 7, (l) => l.name);
};

test("the side facing you is named, biggest first, and the far side is not", () => {
  const found = names(20, 10, 1).map((n) => n.iso3);
  expect(found).toContain("DZA");
  expect(found).not.toContain("USA");
  expect(found).not.toContain("NZL");
  expect(found).not.toContain("LUX"); // no room from here
});

test("names never cover each other", () => {
  const found = names(15, 48, 5);
  expect(found.length).toBeGreaterThan(8);
  for (const a of found) for (const b of found) {
    if (a !== b) expect(Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= 30, `${a.text} ${b.text}`).toBe(true);
  }
});

test("coming closer names the small ones, under their dot when they are tiny", () => {
  expect(names(6.1, 49.8, 12).map((n) => n.iso3)).toContain("LUX");
  expect(names(12.45, 41.9, 12).find((n) => n.iso3 === "VAT")).toMatchObject({ dot: true });
});
