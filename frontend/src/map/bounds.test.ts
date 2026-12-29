import type { Feature, MultiPolygon } from "geojson";
import { mainlandBounds } from "./bounds";

const box = (w: number, s: number, e: number, n: number) => [[[w, s], [e, s], [e, n], [w, n], [w, s]]];
const shape = (...boxes: number[][][][]): Feature<MultiPolygon> => ({
  type: "Feature", properties: {}, geometry: { type: "MultiPolygon", coordinates: boxes },
});

test("frames the largest part, not overseas territory", () => {
  // France and French Guiana would otherwise frame the whole Atlantic
  expect(mainlandBounds(shape(box(-54, 2, -52, 5), box(-5, 42, 8, 51)))).toEqual([-5, 42, 8, 51]);
});

test("a plain polygon works too", () => {
  const f: Feature = { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: box(1, 2, 3, 4) } };
  expect(mainlandBounds(f)).toEqual([1, 2, 3, 4]);
});
