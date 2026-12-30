import { act, cleanup, render, screen, within } from "@testing-library/react";
import { resetTracker } from "../state";
import { Guide, tensionOf } from "./Guide";

const c = (name: string, conflicts: number, events: number, score: number | null) => ({ iso3: name.slice(0, 3).toUpperCase(), iso2: "FR", name, continent: "Africa", conflicts, events, score, change: null });
beforeEach(() => act(resetTracker));
afterEach(cleanup);

test("explains good and bad news, the count, and the four levels", () => {
  render(<Guide countries={[]} />);
  expect(within(screen.getByRole("region", { name: "Good news and bad news" })).getByText("Diplomacy")).toBeTruthy();
  expect(within(screen.getByRole("region", { name: "The levels" })).getAllByRole("listitem").map((l) => l.textContent)).toEqual([
    expect.stringMatching(/^0 to 9Low/), expect.stringMatching(/^10 to 19Moderate/), expect.stringMatching(/^20 to 34High/), expect.stringMatching(/^35 to 100Very high/),
  ]);
});

test("the worked example follows the real formula", () => {
  expect(tensionOf({ good: 500, words: 350, actions: 150 })).toBeCloseTo(25.95, 1); // backend/app/scoring.py
  render(<Guide countries={[]} />);
  expect(screen.getByText(/Tension 26, High/)).toBeTruthy();
});

test("shows with today's countries that a big count is not a high tension", () => {
  render(<Guide countries={[c("Bigland", 900, 3000, 22.4), c("Smallland", 40, 50, 70.2), c("Quiet", 1, 3, null)]} />);
  const now = within(screen.getByRole("region", { name: "Right now" }));
  expect(now.getByText(/Bigland has the most bad news: 900 events/).textContent).toMatch(/tension is 22/);
  expect(now.getByText(/Smallland has the highest tension: 70/).textContent).toMatch(/only 40 bad events/);
});

test("one country that leads both is not compared with itself", () => {
  render(<Guide countries={[c("Bigland", 900, 3000, 60)]} />);
  expect(screen.queryByRole("region", { name: "Right now" })).toBeNull();
});
