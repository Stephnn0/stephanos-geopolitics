import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TrackerEvent } from "../api";
import { resetTracker, useTracker } from "../state";
import { Sidebar } from "./Sidebar";

const feed: TrackerEvent[] = [{
  id: 1, added_at: "2026-12-25T12:00:00Z", iso3: "NER", category: "protest", actor1: "NIGER", actor2: "",
  place: "Niamey, Niger", lat: 1, lon: 1, mentions: 3, url: "https://example.com/a",
  involved: [{ iso3: "NER", iso2: "NE", name: "Niger" }, { iso3: "FRA", iso2: "FR", name: "France" }], outlets: 3,
}];
const tracker = () => renderHook(useTracker).result.current;
beforeEach(() => act(resetTracker));
afterEach(cleanup);

test("each latest event shows the flags of the countries involved", async () => {
  render(<Sidebar feed={feed} />);
  expect(screen.getByText(/Niger → Unknown/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Niger" }).textContent).toBe("🇳🇪 Niger");
  await userEvent.click(screen.getByRole("button", { name: "France" }));
  expect(tracker().selected).toBe("FRA");
});

test("no categories selected", () => {
  const { categories, toggleCategory } = tracker();
  act(() => categories.forEach(toggleCategory));
  render(<Sidebar feed={[]} />);
  expect(screen.getByText("No categories selected.")).toBeTruthy();
});

test("each latest event says how many outlets carry it", () => {
  render(<Sidebar feed={feed} />);
  expect(screen.getByRole("listitem").textContent).toContain("3 outlets");
});

test("each event is red or blue, and says which", () => {
  render(<Sidebar feed={[feed[0], { ...feed[0], id: 2, category: "cooperation" }]} />);
  expect(screen.getAllByRole("listitem").map((r) => [r.getAttribute("data-mood"), /Good news|Bad news/.exec(r.textContent!)![0]])).toEqual([["bad", "Bad news"], ["good", "Good news"]]);
});
