import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { CountryScore, Risk, RiskMonth } from "../api";
import { RiskBarometer, summary } from "./RiskBarometer";

const month = (i: number, risk = 100): RiskMonth => ({
  month: `${2000 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`, risk, threats: 110, acts: 90,
});
const flat = Array.from({ length: 200 }, (_, i) => month(i));

test("the latest month is compared with its own ten-year average", () => {
  expect(summary([...flat, month(200, 150)])).toBe("In Sep 2016 it stood at 150, which is 50% above its average of the ten years before.");
  expect(summary([...flat, month(200, 80)])).toContain("20% below");
  expect(summary([...flat, month(200, 102)])).toContain("close to its average");
});

describe("on screen", () => {
  let asked: string[];
  beforeEach(() => {
    asked = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(url);
      const body: Risk = { fetched_at: "2026-12-29T10:00:00Z", stale: false, world: flat, available: ["USA"],
        country: url.includes("USA") ? [{ month: "2016-08", value: 3.1 }] : null };
      return new Response(JSON.stringify(body));
    });
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
  const countries = [{ iso3: "USA", name: "United States" }, { iso3: "FRA", name: "France" }] as CountryScore[];
  const show = () => render(<QueryClientProvider client={new QueryClient()}><RiskBarometer countries={countries} /></QueryClientProvider>);
  const rows = () => within(screen.getByRole("table", { hidden: true })).getAllByRole("row", { hidden: true }).length - 1;

  test("five years at first, everything on request", async () => {
    show();
    await screen.findByRole("figure");
    expect(rows()).toBe(60);
    act(() => screen.getByRole("button", { name: "All since 2000" }).click());
    expect(rows()).toBe(200);
  });

  test("a country with its own index can be chosen", async () => {
    show();
    const select = await screen.findByLabelText<HTMLSelectElement>("Index for");
    expect([...select.options].map((o) => o.text)).toEqual(["The world", "United States"]);
    fireEvent.change(select, { target: { value: "USA" } });
    expect(await screen.findByRole("figure", { name: /United States/ })).toBeTruthy();
    expect(asked.at(-1)).toBe("/api/risk?iso3=USA");
  });
});
