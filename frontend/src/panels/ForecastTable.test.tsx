import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import type { AllForecasts } from "../api";
import { resetTracker, useTracker } from "../state";
import { ForecastTable } from "./ForecastTable";

afterEach(() => { cleanup(); act(resetTracker); });
const row = (i: number) => ({ iso3: `C${i}`, iso2: "FR", name: `Country ${i}`, month: "2026-12", deaths: 40.4, chance: 0.9 });
const data: AllForecasts = { fetched_at: "2026-12-29T10:00:00Z", stale: false, countries: Array.from({ length: 12 }, (_, i) => row(i)) };

test("lists the ten highest and opens a country on the globe", () => {
  render(<ForecastTable data={data} failed={false} />);
  expect(screen.getAllByRole("row")).toHaveLength(11); // with the heading
  expect(screen.getByRole("heading").textContent).toContain("Dec 2026");
  act(() => screen.getByRole("button", { name: /Country 3/ }).click());
  const { section, selected } = renderHook(useTracker).result.current;
  expect([section, selected]).toEqual(["globe", "C3"]);
});

test("says when it is unavailable", () => {
  render(<ForecastTable data={undefined} failed />);
  expect(screen.getByText(/unavailable right now/)).toBeTruthy();
});
