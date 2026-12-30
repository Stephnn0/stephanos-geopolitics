import { act, cleanup, render, renderHook, screen, within } from "@testing-library/react";
import type { CountryScore } from "../api";
import { resetTracker, useTracker } from "../state";
import { CountryList } from "./CountryList";

const countries: CountryScore[] = Array.from({ length: 12 }, (_, i) => ({
  iso3: `A${i}`, iso2: "FR", name: `Country ${i}`, continent: "Africa", events: 100, conflicts: 50 - i,
  score: i === 0 ? null : 20, change: null,
}));
beforeEach(() => act(resetTracker));
afterEach(cleanup);

test("shows ten per continent, then all on request", () => {
  render(<CountryList countries={countries} />);
  const africa = within(screen.getByRole("region", { name: "Africa" }));
  expect(africa.getAllByRole("listitem")).toHaveLength(10);
  act(() => africa.getByRole("button", { name: "Show all 12" }).click());
  expect(africa.getAllByRole("listitem")).toHaveLength(12);
  act(() => africa.getByRole("button", { name: "Show top 10" }).click());
  expect(africa.getAllByRole("listitem")).toHaveLength(10);
});

test("a row says how much news is bad and good, and names its tension level", () => {
  render(<CountryList countries={countries} />);
  const rows = screen.getAllByRole("listitem");
  expect(rows[0].textContent).toContain("🇫🇷");
  expect(rows[0].textContent).toContain("50 bad, 50 good");
  expect(rows[0].textContent).toContain("Not enough data"); // never a 0
  expect(rows[1].textContent).toContain("Tension 20High");
  act(() => within(rows[1]).getByRole("button").click());
  expect(renderHook(useTracker).result.current.selected).toBe("A1");
});

test("says what the numbers are, and when there is nothing yet", () => {
  const { rerender } = render(<CountryList countries={countries} />);
  expect(screen.getByText(/not a risk rating/)).toBeTruthy();
  rerender(<CountryList countries={[]} />);
  expect(screen.getByText(/No news stored for this period yet/)).toBeTruthy();
});

test("shows that it is loading before the first answer", () => {
  render(<CountryList countries={undefined} />);
  expect(screen.getByRole("status").textContent).toBe("Loading countries");
});
