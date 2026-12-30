import { source } from "./fixture";
import { readLands } from "./shapes";
import { flight, landAt, projectionOf, turn, viewOf, zoomBy } from "./view";

const start = { lon: 0, lat: 0, zoom: 1 };

test("dragging right shows what is west, dragging down what is north", () => {
  const after = turn(start, 100, 50, 1000);
  expect(after.lon).toBeCloseTo(-5.73, 1);
  expect(after.lat).toBeCloseTo(2.86, 1);
});

test("turning goes around the world, but never over a pole", () => {
  expect(turn({ ...start, lon: -179 }, 100, 0, 1000).lon).toBeCloseTo(175.27, 1);
  expect(turn(start, 0, 9999, 1000).lat).toBe(85);
});

test("zooming keeps the place under the pointer, and stops at both ends", () => {
  expect(zoomBy(start, 2, 0, 0, 1000)).toEqual({ lon: 0, lat: 0, zoom: 2 });
  expect(zoomBy(start, 2, 100, -100, 1000).lon).toBeCloseTo(2.86, 1); // half of the way there
  expect(zoomBy(start, 2, 100, -100, 1000).lat).toBeCloseTo(2.86, 1);
  expect(zoomBy(start, 0.5, 100, 100, 1000)).toEqual(start);
  expect(zoomBy(start, 1e6, 0, 0, 1000).zoom).toBe(60);
});

test("a country is shown from as near as its size allows", () => {
  const france = viewOf({ middle: [2, 47], size: 0.13 });
  expect(france).toMatchObject({ lon: 2, lat: 47 });
  expect(france.zoom).toBeGreaterThan(3);
  expect(viewOf({ middle: [100, 60], size: 0.7 }).zoom).toBeLessThan(2);
  expect(viewOf({ middle: [12.4, 41.9], size: 0.0001 }).zoom).toBe(24); // its neighbours still help to place it
});

test("a flight takes the shortest way, and rises on a long one", () => {
  const japan = { lon: 170, lat: 0, zoom: 5 };
  const alaska = { lon: -170, lat: 0, zoom: 5 };
  const chile = { lon: -20, lat: 0, zoom: 5 };
  expect(flight(japan, alaska, 0)).toEqual(japan);
  expect(flight(japan, alaska, 1)).toEqual(alaska);
  expect(Math.abs(flight(japan, alaska, 0.5).lon)).toBeCloseTo(180);
  expect(flight(japan, chile, 0.5).zoom).toBeLessThan(2.5);
  expect(flight(japan, alaska, 0.5).zoom).toBeGreaterThan(2.5);
});

test("pointing finds the country there, and tiny ones near it", () => {
  const lands = readLands(source);
  const at = (lon: number, lat: number, zoom: number, dx = 0, dy = 0) =>
    landAt(lands, projectionOf({ lon, lat, zoom }, 300, 800, 700), 400 + dx, 350 + dy)?.iso3;
  expect(at(2, 47, 1)).toBe("FRA");
  expect(at(28.5, -29.5, 6)).toBe("LSO"); // inside South Africa
  expect(at(-30, 30, 1)).toBeUndefined(); // the Atlantic
  expect(at(103.8, 1.35, 1.5, 6, 0)).toBe("SGP");
  expect(at(2, 47, 1, 350, 0)).toBeUndefined(); // beside the globe
});
