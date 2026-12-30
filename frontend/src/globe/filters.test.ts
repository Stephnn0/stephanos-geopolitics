import type { CountryScore } from "../api";
import { countIn, fillsBy, FILTERS, groupOf, matching, summary } from "./filters";

const countries = ["USA", "MEX", "KEN", "DEU", "FRA", "ATA"].map((iso3) => ({ iso3, name: iso3 }) as CountryScore);
const traits = {
  USA: { system: "presidential", structure: "federal" }, MEX: { system: "presidential", structure: "federal" },
  KEN: { system: "presidential", structure: "unitary" }, DEU: { system: "parliamentary", structure: "federal" },
  FRA: { system: "semi", structure: "unitary" },
};
const world = { countries, traits };
const codes = (list: CountryScore[]) => list.map((c) => c.iso3);
const [system, structure] = FILTERS;

test("every filter and every group has its own key, and groups of one filter their own color", () => {
  expect(new Set(FILTERS.map((f) => f.key)).size).toBe(FILTERS.length);
  for (const { groups } of FILTERS) {
    expect(new Set(groups.map((g) => g.key)).size).toBe(groups.length);
    expect(new Set(groups.map((g) => g.color)).size).toBe(groups.length);
  }
});

test("groups of one filter add up, and different filters narrow each other", () => {
  expect(codes(matching(world, {}))).toEqual(codes(countries));
  expect(codes(matching(world, { system: ["presidential"] }))).toEqual(["USA", "MEX", "KEN"]);
  expect(codes(matching(world, { system: ["presidential", "semi"] }))).toEqual(["USA", "MEX", "KEN", "FRA"]);
  expect(codes(matching(world, { system: ["presidential"], structure: ["federal"] }))).toEqual(["USA", "MEX"]);
  expect(codes(matching(world, { system: [] }))).toEqual(codes(countries)); // nothing chosen is no filter
});

test("a count says what choosing a group would give, beside the other filters", () => {
  expect(countIn(world, {}, system).get("presidential")).toBe(3);
  expect(countIn(world, { structure: ["federal"] }, system).get("presidential")).toBe(2);
  expect(countIn(world, { system: ["semi"] }, system).get("presidential")).toBe(3); // its own choice does not count
});

test("matching countries of one group share its color, and the others have none", () => {
  const fills = fillsBy(world, { system: ["presidential"] }, system);
  expect([...fills.keys()]).toEqual(["USA", "MEX", "KEN"]);
  expect(new Set(fills.values())).toEqual(new Set([system.groups.find((g) => g.key === "presidential")!.color]));
  expect(fillsBy(world, {}, structure).has("ATA")).toBe(false); // no government, no group
});

test("a country's group and a filter's choice can be put in words", () => {
  expect(groupOf(world, system, "DEU")?.label).toBe("Parliamentary republic");
  expect(groupOf(world, system, "ATA")).toBeUndefined();
  expect(summary(system, {})).toBe("");
  expect(summary(structure, { structure: ["federal"] })).toBe("Federal");
});
