import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TrackerEvent } from "../api";
import { resetTracker, useTracker } from "../state";
import { Sidebar } from "./Sidebar";

const country = (iso3: string, iso2: string, name: string) => ({
  iso3, iso2, name, continent: "Africa", score: 20, change: 2, events: 50, conflicts: 5,
});
const countries = [country("NER", "NE", "Niger"), country("NGA", "NG", "Nigeria"), country("CIV", "CI", "Ivory Coast")];
const feed: TrackerEvent[] = [{
  id: 1, added_at: "2026-12-25T12:00:00Z", iso3: "NER", category: "protest", actor1: "NIGER", actor2: "",
  place: "Niamey, Niger", lat: 1, lon: 1, mentions: 3, url: "https://example.com/a",
  involved: [{ iso3: "NER", iso2: "NE", name: "Niger" }, { iso3: "FRA", iso2: "FR", name: "France" }],
}];
const tracker = () => renderHook(useTracker).result.current;
beforeEach(() => act(resetTracker));
afterEach(cleanup);

test("each latest event shows the flags of the countries involved", async () => {
  render(<Sidebar countries={countries} feed={feed} />);
  expect(screen.getByText(/Niger → Unknown/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Niger" }).textContent).toBe("🇳🇪 Niger");
  await userEvent.click(screen.getByRole("button", { name: "France" }));
  expect(tracker().selected).toBe("FRA");
});

test("no categories selected", () => {
  const { categories, toggleCategory } = tracker();
  act(() => categories.forEach(toggleCategory));
  render(<Sidebar countries={countries} feed={[]} />);
  expect(screen.getByText("No categories selected.")).toBeTruthy();
});

test("search: type, Enter, open", async () => {
  render(<Sidebar countries={countries} feed={feed} />);
  const box = screen.getByRole("combobox", { name: "Find a country" });
  await userEvent.type(box, "nig");
  expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["🇳🇪 Niger", "🇳🇬 Nigeria"]);
  await userEvent.type(box, "{ArrowDown}{Enter}");
  expect(tracker().selected).toBe("NGA");
  expect((box as HTMLInputElement).value).toBe("");
  await userEvent.type(box, "coast{Enter}");
  expect(tracker().selected).toBe("CIV");
  await userEvent.type(box, "zzz");
  expect(screen.getByText("No country matches.")).toBeTruthy();
});
