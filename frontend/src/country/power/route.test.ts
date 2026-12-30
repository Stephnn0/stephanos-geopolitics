import type { Link, NodeId } from "./model";
import { type Boxes, path, route } from "./route";

const boxes: Boxes = {
  parliament: { left: 0, top: 0, width: 100, height: 300 }, courts: { left: 400, top: 0, width: 100, height: 300 },
  state: { left: 200, top: 0, width: 100, height: 90 }, cabinet: { left: 200, top: 130, width: 100, height: 60 },
  voters: { left: 0, top: 360, width: 500, height: 50 },
};
const link = (from: NodeId, to: NodeId): Link => ({ from, to, label: "", text: "" });

test("lines between two parts run side by side, not on top of each other", () => {
  const [a, b] = route([link("state", "parliament"), link("parliament", "state")], boxes);
  expect(a.d).toBe("M200 30L100 30");
  expect(b.d).toBe("M100 60L200 60");
});

test("voters reach a side straight up, and a leader through the gutter", () => {
  const [side, leader] = route([link("voters", "parliament"), link("voters", "state")], boxes);
  expect(side.d).toBe("M50 360L50 300");
  expect(leader.d).toMatch(/^M178 360L.*L200 77\.4/);
});

test("a short side is left from below, and the two lines under the leaders do not cross", () => {
  const [strike, confirm] = route([link("courts", "parliament"), link("parliament", "courts")], { ...boxes, parliament: { left: 0, top: 0, width: 100, height: 120 } });
  expect(strike).toMatchObject({ y: 222, wide: true });
  expect(strike.d).toMatch(/^M400 222L.*L88 120$/);
  expect(confirm.d).toMatch(/^M74 120L.*L400 252$/);
});

test("a part that is not on the page has no line, and corners are round", () => {
  expect(route([link("above", "state")], boxes)).toEqual([]);
  expect(path([[0, 0], [0, 50], [50, 50]])).toBe("M0 0L0 40Q0 50 10 50L50 50");
});
