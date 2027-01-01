import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { withQueries } from "../../withQueries";
import { Companies } from "./Companies";
import { Figures, Sectors } from "./Figures";
import { latest, say, trimmed } from "./model";

let replies: Record<string, unknown>;
const series = {
  fetched_at: "2026-12-29T00:00:00Z", stale: false, years: [2000, 2001, 2002],
  figures: { gdp: [null, 2e9, 3.25e12], growth: [1, -7.5, null], services: [50, null, 60], industry: [30, 20, 25], farming: [20, 20, 5] },
};
beforeEach(() => {
  replies = { "/api/country/KEN/series": series };
  vi.stubGlobal("fetch", async (url: string) => (replies[url] ? Response.json(replies[url]) : new Response("", { status: 503 })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const show = (what: React.ReactNode) => render(what, { wrapper: withQueries() });

test("values are written with their unit, and gaps at the ends are left off", () => {
  expect([say(3.25e12, "money"), say(1234, "number"), say(2.345, "percent"), say(71.44, "years")]).toEqual(["$3.3T", "1,234", "2.3%", "71.4 years"]);
  expect(latest([1, 2, null])).toEqual({ value: 2, at: 1 });
  expect(latest([null])).toBeNull();
  expect(trimmed([1, 2, 3, 4], [null, 5, null, 6])).toEqual({ years: [2, 3, 4], values: [5, null, 6] });
});

test("each figure has its newest value, and the one chosen is drawn", async () => {
  show(<Figures iso3="KEN" block="economics" />);
  expect(await screen.findByRole("figure", { name: "Economy (GDP) by year" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Inflation/ })).toBeNull(); // nothing is known about it
  await userEvent.click(screen.getByRole("button", { name: "Growth -7.5% 2001" }));
  const chart = within(screen.getByRole("figure", { name: "Growth by year" }));
  expect(chart.getByText("-10.0%")).toBeTruthy(); // the axis goes below zero
});

test("the parts of the economy can be seen year by year", async () => {
  show(<Sectors iso3="KEN" />);
  const part = await screen.findByRole("region", { name: "What the economy is made of" });
  expect(part.textContent).toMatch(/Services 60%.*2002/);
  fireEvent.change(screen.getByRole("slider"), { target: { value: "0" } });
  expect(part.textContent).toMatch(/Services 50%.*2000/); // 2001 has a gap
});

test("no figures, and a failure, say so", async () => {
  replies["/api/country/KEN/series"] = { ...series, years: [], figures: {} };
  show(<Figures iso3="KEN" block="security" />);
  expect(await screen.findByText(/no such figures/)).toBeTruthy();
  cleanup();
  replies = {};
  show(<Figures iso3="KEN" block="security" />);
  expect(await screen.findByText(/could not be reached/)).toBeTruthy();
});

test("companies are in order of fame, or of revenue", async () => {
  const firm = (name: string, revenue: [number, number] | null, domain: string | null = null) => ({ name, field: "Chips", since: 1987, domain, revenue, staff: null });
  replies["/api/country/KEN/companies"] = [firm("Famous", [1e9, 2024], "famous.com"), firm("Unknown size", null), firm("Large", [9e10, 2025])];
  show(<Companies iso3="KEN" />);
  const names = () => screen.getAllByRole("listitem").map((l) => l.querySelector("strong")!.textContent);
  await screen.findByText("Large");
  expect(names()).toEqual(["Famous", "Unknown size", "Large"]);
  expect(screen.getByRole("link", { name: "Famous" }).getAttribute("href")).toBe("https://famous.com/");
  await userEvent.click(screen.getByRole("button", { name: "Largest revenue" }));
  expect(names()).toEqual(["Large", "Famous"]);
});
