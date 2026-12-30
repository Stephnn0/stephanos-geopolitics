import { act, cleanup, render, renderHook, screen, within } from "@testing-library/react";
import type { CountryScore } from "../api";
import { resetTracker, useTracker } from "../state";
import { TopCountries } from "./TopCountries";

const c = (name: string, good: number, bad: number): CountryScore => ({ iso3: name.toUpperCase(), iso2: "FR", name, continent: "Africa", events: good + bad, conflicts: bad, score: 20, change: null });
const countries = [c("Ada", 90, 1), c("Bea", 80, 70), c("Cat", 5, 60), c("Dot", 40, 50), c("Eve", 30, 40), c("Fay", 20, 30), c("Gus", 0, 0)];
beforeEach(() => act(resetTracker));
afterEach(cleanup);

const names = (title: string) => within(screen.getByRole("region", { name: title })).getAllByRole("listitem").map((l) => /Ada|Bea|Cat|Dot|Eve|Fay|Gus/.exec(l.textContent!)![0]);

test("three lists of five: most good, most bad, and most of both, in that order", () => {
  render(<TopCountries countries={countries} />);
  expect(screen.getAllByRole("region").map((r) => r.getAttribute("aria-label"))).toEqual(["Most good news", "Most bad news", "Most news overall"]);
  expect(names("Most good news")).toEqual(["Ada", "Bea", "Dot", "Eve", "Fay"]);
  expect(names("Most bad news")).toEqual(["Bea", "Cat", "Dot", "Eve", "Fay"]);
  expect(names("Most news overall")).toEqual(["Bea", "Ada", "Dot", "Eve", "Cat"]);
});

test("a count says what it counts, and a row opens its country", () => {
  render(<TopCountries countries={countries} />);
  const good = within(screen.getByRole("region", { name: "Most good news" }));
  expect(good.getAllByRole("listitem")[0].textContent).toContain("90 good");
  expect(within(screen.getByRole("region", { name: "Most news overall" })).getAllByRole("listitem")[0].textContent).toContain("150 events");
  act(() => good.getByRole("button", { name: /Ada/ }).click());
  expect(renderHook(useTracker).result.current.selected).toBe("ADA");
});

test("countries without any such news are left out", () => {
  render(<TopCountries countries={[c("Ada", 3, 0), c("Gus", 0, 0)]} />);
  expect(names("Most good news")).toEqual(["Ada"]);
  expect(screen.queryByRole("region", { name: "Most bad news" })).toBeNull();
});
