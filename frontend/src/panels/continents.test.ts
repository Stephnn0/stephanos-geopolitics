import type { CountryScore } from "../api";
import { byContinent } from "./continents";

const c = (name: string, continent: string, conflicts: number, events = 50): CountryScore => ({
  iso3: name, iso2: "FR", name, continent, conflicts, events, score: 1, change: null,
});

test("most conflict first, for continents and the countries in them", () => {
  const groups = byContinent([
    c("Kenya", "Africa", 3), c("Iran", "Asia", 40), c("Mali", "Africa", 9), c("India", "Asia", 60),
  ]);
  expect(groups.map((g) => [g.continent, g.conflicts, g.countries.map((x) => x.name)])).toEqual([
    ["Asia", 100, ["India", "Iran"]],
    ["Africa", 12, ["Mali", "Kenya"]],
  ]);
});

test("ties go by events, then name; countries without any news are left out", () => {
  const [g] = byContinent([c("B", "Asia", 0, 5), c("A", "Asia", 0, 5), c("C", "Asia", 0, 9), c("D", "Asia", 0, 0), c("E", "Oceania", 0, 0)]);
  expect(g.countries.map((x) => x.name)).toEqual(["C", "A", "B"]);
  expect(byContinent([c("E", "Oceania", 0, 0)])).toEqual([]);
});
