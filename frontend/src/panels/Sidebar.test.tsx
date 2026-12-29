import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TrackerEvent } from "../api";
import { resetTracker, useTracker } from "../state";
import { Sidebar } from "./Sidebar";

const countries = [
  { iso3: "NER", name: "Niger", score: 20, change: 2, events: 50 },
  { iso3: "NGA", name: "Nigeria", score: 30, change: -8, events: 50 },
  { iso3: "CIV", name: "Ivory Coast", score: null, change: null, events: 0 },
];
const feed: TrackerEvent[] = [{
  id: 1, added_at: "2026-12-25T12:00:00Z", iso3: "NER", category: "protest", actor1: "NIGER", actor2: "",
  place: "Niamey, Niger", lat: 1, lon: 1, mentions: 3, url: "https://example.com/a",
}];
const tracker = () => renderHook(useTracker).result.current;
beforeEach(() => act(resetTracker));
afterEach(cleanup);

test("moves, and what is missing when history is short", () => {
  const { rerender } = render(<Sidebar countries={countries} feed={feed} coverageHours={48} />);
  const names = screen.getAllByRole("button", { name: /^Niger/ }).map((b) => b.textContent);
  expect(names[0]).toContain("Nigeria");
  rerender(<Sidebar countries={countries} feed={feed} coverageHours={40} />);
  expect(screen.getByText("Needs 8 more hours of history.")).toBeTruthy();
});

test("clicking a feed item selects its country and flies there", async () => {
  render(<Sidebar countries={countries} feed={feed} coverageHours={48} />);
  await userEvent.click(screen.getByRole("button", { name: /Niger → Unknown/ }));
  expect(tracker().selected).toBe("NER");
  expect(tracker().flight).toEqual({ iso3: "NER" });
});

test("no categories selected", () => {
  const { categories, toggleCategory } = tracker();
  act(() => categories.forEach(toggleCategory));
  render(<Sidebar countries={countries} feed={[]} coverageHours={48} />);
  expect(screen.getByText("No categories selected.")).toBeTruthy();
});

test("search: type, Enter, fly", async () => {
  render(<Sidebar countries={countries} feed={feed} coverageHours={48} />);
  const box = screen.getByRole("combobox", { name: "Find a country" });
  await userEvent.type(box, "nig");
  expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Niger", "Nigeria"]);
  await userEvent.type(box, "{ArrowDown}{Enter}");
  expect(tracker().flight).toEqual({ iso3: "NGA" });
  expect((box as HTMLInputElement).value).toBe("");
  await userEvent.type(box, "coast{Enter}");
  expect(tracker().selected).toBe("CIV");
  await userEvent.type(box, "zzz");
  expect(screen.getByText("No country matches.")).toBeTruthy();
});
