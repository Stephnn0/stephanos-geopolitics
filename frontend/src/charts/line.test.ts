import { niceMax, segments } from "./line";

test("a missing value breaks the line instead of drawing zero", () => {
  expect(segments([0, 10, null, 5, 10], 10)).toEqual({
    line: "M0 100L25 0M75 50L100 0",
    dots: "",
  });
});

test("a value with no neighbours becomes a dot", () => {
  expect(segments([null, 5, null], 10)).toEqual({ line: "", dots: "M50 50h0" });
  expect(segments([5], 10)).toEqual({ line: "", dots: "M50 50h0" });
});

test("the axis ends on a round number at or above the data", () => {
  expect([0, 0.4, 7, 38, 100, 101, 4396].map(niceMax)).toEqual([1, 0.5, 10, 50, 100, 200, 5000]);
});

test("values below zero are measured from the bottom of the axis", () => {
  expect(segments([-10, 0, 10], 10, -10).line).toBe("M0 100L50 50L100 0");
});
