import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import type { CountryForecast } from "../api";
import { Forecast } from "./Forecast";

let answer: CountryForecast | null;
beforeEach(() => vi.stubGlobal("fetch", async () => new Response(JSON.stringify(answer), { status: answer ? 200 : 503 })));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const show = () => render(<QueryClientProvider client={client()}><Forecast iso3="UKR" /></QueryClientProvider>);
const month = (m: string, p: number) => ({ month: m, deaths: 10, chance: p });

test("shows the next three months and who made the forecast", async () => {
  answer = { fetched_at: "2026-12-29T10:00:00Z", stale: false,
    months: [month("2027-01", 1), month("2027-02", 0.5), month("2027-03", 0), month("2027-04", 0.2)] };
  show();
  expect((await screen.findAllByText("Jan 2027")).length).toBeGreaterThan(0);
  const list = screen.getByRole("list", { name: "Next three months" });
  expect([...list.children].map((li) => li.textContent)).toEqual(
    ["Jan 2027over 99.9%", "Feb 202750%", "Mar 2027under 0.1%"]);
  expect(screen.getByText(/25 or more battle deaths/)).toBeTruthy();
  expect(screen.getByText(/Forecast by/).textContent).toContain("VIEWS, not by this app");
  expect(screen.queryByText(/could not be reached/)).toBeNull();
});

test("an old copy says when it is from", async () => {
  answer = { fetched_at: "2026-11-02T10:00:00Z", stale: true, months: [month("2027-01", 0.4)] };
  show();
  expect(await screen.findByText(/could not be reached\. Showing the copy from 2 Nov|Nov 2/)).toBeTruthy();
});

test("no forecast and no source read differently", async () => {
  answer = { fetched_at: "2026-12-29T10:00:00Z", stale: false, months: [] };
  const { unmount } = show();
  expect(await screen.findByText("VIEWS has no forecast for this country.")).toBeTruthy();
  unmount();
  answer = null;
  show();
  expect(await screen.findByText(/unavailable right now/)).toBeTruthy();
});
