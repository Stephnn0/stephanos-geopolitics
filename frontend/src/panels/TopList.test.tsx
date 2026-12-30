import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import type { CountryScore } from "../api";
import { resetTracker, useTracker } from "../state";
import { TopList } from "./TopList";

const c = (name: string, good: number, bad: number): CountryScore => ({ iso3: name.toUpperCase(), iso2: "FR", name, continent: "Africa", events: good + bad, conflicts: bad, score: 20, change: null });
const countries = [c("Ada", 90, 1), c("Bea", 80, 70), c("Cat", 5, 60), c("Dot", 40, 50), c("Gus", 0, 0)];
beforeEach(() => act(resetTracker));
afterEach(cleanup);
const names = () => screen.queryAllByRole("listitem").map((l) => /Ada|Bea|Cat|Dot|Gus/.exec(l.textContent!)![0]);

test("each list puts the most of its kind first, and leaves out countries with none", () => {
  const { rerender } = render(<TopList by="good" countries={countries} />);
  expect(names()).toEqual(["Ada", "Bea", "Dot", "Cat"]);
  rerender(<TopList by="bad" countries={countries} />);
  expect(names()).toEqual(["Bea", "Cat", "Dot", "Ada"]);
  rerender(<TopList by="most" countries={countries} />);
  expect(names()).toEqual(["Bea", "Ada", "Dot", "Cat"]);
});

test("it stops at twenty", () => {
  render(<TopList by="good" countries={Array.from({ length: 30 }, (_, i) => ({ ...c("Ada", i + 1, 0), iso3: `A${i}` }))} />);
  expect(screen.getAllByRole("listitem")).toHaveLength(20);
});

test("a count says what it counts, and a row opens its country", () => {
  const { rerender } = render(<TopList by="most" countries={countries} />);
  expect(screen.getAllByRole("listitem")[0].textContent).toContain("150 events");
  rerender(<TopList by="good" countries={countries} />);
  expect(screen.getAllByRole("listitem")[0].textContent).toContain("90 good");
  act(() => screen.getByRole("button", { name: /Ada/ }).click());
  expect(renderHook(useTracker).result.current.selected).toBe("ADA");
});

test("says when it is loading, and when there is nothing", () => {
  const { rerender } = render(<TopList by="bad" countries={undefined} />);
  expect(screen.getByRole("status")).toBeTruthy();
  rerender(<TopList by="bad" countries={[c("Ada", 3, 0)]} />);
  expect(screen.getByText("No such news in this period.")).toBeTruthy();
});
