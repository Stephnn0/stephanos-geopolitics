import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import type { CountryScore, Metric, Profiles } from "../api";
import { resetTracker, useTracker } from "../state";
import { Compare } from "./Compare";

const NAMES: Record<string, string> = { USA: "United States", CHN: "China", FRA: "France", DEU: "Germany", TWN: "Taiwan" };
const countries = Object.entries(NAMES).map(([iso3, name]) => ({ iso3, iso2: iso3.slice(0, 2), name }) as CountryScore);
const metric = (change: Partial<Metric> = {}): Metric => ({ label: "GDP", unit: "US$", value: 25e12, year: 2025, rank: 2, of: 180, ...change });
let missing: string[];
let blank: boolean;
beforeEach(() => {
  act(resetTracker); missing = []; blank = false;
  vi.stubGlobal("fetch", async (url: string) => {
    const codes = decodeURIComponent(url).split("iso3=")[1].split(",");
    const metrics = [blank ? metric({ value: null, year: null, rank: null }) : metric()];
    const body: Profiles = { fetched_at: "2026-12-29T10:00:00Z", stale: false, missing,
      countries: codes.map((c) => ({ ...countries.find((x) => x.iso3 === c)!, domains: [{ key: "economy", label: "Economy", metrics }] })) };
    return new Response(JSON.stringify(body));
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const show = () => render(<QueryClientProvider client={new QueryClient()}><Compare countries={countries} /></QueryClientProvider>);
const compared = () => renderHook(useTracker).result.current.compared;

test("one table per domain, with the year and rank under each value", async () => {
  show();
  const table = within(await screen.findByRole("table", { name: "Economy" }));
  expect(table.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["", expect.stringContaining("United States"), expect.stringContaining("China")]);
  expect(table.getAllByRole("cell")[0].textContent).toBe("$25 trillion2025, 2nd of 180");
  expect(screen.getByText(/There is no overall score/)).toBeTruthy();
});

test("a missing value says so", async () => {
  blank = true;
  show();
  expect((await screen.findAllByText("No data")).length).toBe(2);
});

test("a source that is down is named", async () => {
  missing = ["UNHCR"];
  show();
  expect(await screen.findByText(/UNHCR could not be reached/)).toBeTruthy();
});

test("countries can be added up to four, and removed down to one", async () => {
  show();
  await screen.findByRole("table");
  fireEvent.change(screen.getByLabelText("Add a country"), { target: { value: "FRA" } });
  fireEvent.change(await screen.findByLabelText("Add a country"), { target: { value: "DEU" } });
  expect(compared()).toEqual(["USA", "CHN", "FRA", "DEU"]);
  expect(screen.queryByLabelText("Add a country")).toBeNull();
  for (const name of ["China", "France", "Germany"]) act(() => screen.getByRole("button", { name: `Remove ${name}` }).click());
  expect(compared()).toEqual(["USA"]);
  expect(screen.queryByRole("button", { name: /Remove/ })).toBeNull();
});
