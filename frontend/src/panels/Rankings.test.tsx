import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, renderHook, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetTracker, useTracker } from "../state";
import { Rankings } from "./Rankings";

const metrics = [
  { key: "gdp", block: "economics", label: "Size of economy", unit: "US$" },
  { key: "stability", block: "security", label: "Political stability", unit: "index" },
  { key: "internet", block: "technology", label: "People online", unit: "% of people" },
];
const row = (i: number) => ({ iso3: `C${i}`, iso2: "KE", name: `Country ${i}`, value: 100 - i, year: 2024, rank: i });
beforeEach(() => {
  act(resetTracker);
  vi.stubGlobal("fetch", async (url: string) =>
    Response.json({ fetched_at: "2026-12-29T00:00:00Z", stale: false, metrics, metric: metrics.find((m) => url.endsWith(m.key)), countries: Array.from({ length: 30 }, (_, i) => row(i + 1)) }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const show = () => render(<QueryClientProvider client={new QueryClient()}><Rankings /></QueryClientProvider>);

test("shows the top twenty, then all, and opens a country page", async () => {
  show();
  const table = await screen.findByRole("table", { name: "Size of economy" });
  expect(within(table).getAllByRole("row")).toHaveLength(21);
  await userEvent.click(screen.getByRole("button", { name: "Show all 30" }));
  expect(within(table).getAllByRole("row")).toHaveLength(31);
  await userEvent.click(screen.getByRole("button", { name: /Country 3$/ }));
  expect(renderHook(useTracker).result.current.selected).toBe("C3");
});

test("the figures are grouped by building block", async () => {
  show();
  const choice = await screen.findByRole("combobox", { name: "Figure" });
  expect([...choice.querySelectorAll("optgroup")].map((g) => g.label)).toEqual(["Economics", "Security", "Technology"]);
  await userEvent.selectOptions(choice, "internet");
  expect(await screen.findByRole("table", { name: "People online" })).toBeTruthy();
});
