import { projectionOf } from "../../globe/view";
import { source } from "../../globe/fixture";
import { readLands } from "../../globe/shapes";
import { fit, place, spotAt } from "./draw";
import { KINDS, type Point } from "../resources/kinds";

const view = { lon: 0, lat: 0, zoom: 4 };
const spots = ([[0, 0, "middle", 5000], [0, 0.2, "small", 1], [0, 170, "far side", 1], [40, 0, "off the map", 1]] as Point[]).map((point) => ({ kind: KINDS[2], point }));
const placed = place(spots, view, projectionOf(view, 200, 400, 400), 400, 400);

test("only what is in view gets a place", () => {
  expect(placed.map((p) => p.point[2])).toEqual(["middle", "small"]);
  expect(placed[0]).toMatchObject({ x: 200, y: 200 });
  expect(placed[0].r).toBeGreaterThan(placed[1].r);
});

test("a small mark on top of a large one can be pointed at", () => {
  expect(spotAt(placed, placed[1].x, 200)?.point[2]).toBe("small");
  expect(spotAt(placed, 194, 200)?.point[2]).toBe("middle");
  expect(spotAt(placed, 20, 20)).toBeNull();
});

test("a country starts whole and as large as fits, whatever its shape", () => {
  const lands = readLands(source);
  for (const [iso3, width, height] of [["USA", 1000, 500], ["USA", 350, 350], ["DZA", 1000, 500], ["LUX", 400, 700]] as const) {
    const land = lands.find((l) => l.iso3 === iso3)!;
    const projection = projectionOf(fit(land, width, height), Math.min(width, height) / 2, width, height);
    const largest = (land.shape.type === "Polygon" ? [land.shape.coordinates] : land.shape.coordinates).reduce((a, b) => (b[0].length > a[0].length ? b : a));
    const on = largest[0].map((p) => projection(p as [number, number])!);
    const [xs, ys] = [on.map((p) => p[0]), on.map((p) => p[1])];
    expect(Math.min(...xs) > 0 && Math.min(...ys) > 0 && Math.max(...xs) < width && Math.max(...ys) < height, `${iso3} is cut off`).toBe(true);
    expect(Math.max((Math.max(...xs) - Math.min(...xs)) / width, (Math.max(...ys) - Math.min(...ys)) / height), `${iso3} is small`).toBeGreaterThan(0.35);
  }
});
