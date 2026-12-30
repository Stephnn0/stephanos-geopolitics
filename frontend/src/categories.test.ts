import { CATEGORIES, moodOf } from "./categories";

test("only diplomacy is good news, and there are exactly two colours", () => {
  expect(CATEGORIES.filter((c) => moodOf(c.key) === "good").map((c) => c.key)).toEqual(["cooperation"]);
  expect(new Set(CATEGORIES.map((c) => c.color)).size).toBe(2);
});

test("shape still tells the six kinds apart", () => {
  expect(new Set(CATEGORIES.map((c) => c.shape)).size).toBe(6);
});
