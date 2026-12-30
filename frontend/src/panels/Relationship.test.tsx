import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import type { CountryScore, PairDetail } from "../api";
import { resetTracker, useTracker } from "../state";
import { Relationship } from "./Relationship";

const country = (iso3: string, iso2: string, name: string) =>
  ({ iso3, iso2, name, continent: "Europe", score: 1, change: null, events: 1, conflicts: 1 }) as CountryScore;
const countries = [country("CHN", "CN", "China"), country("FRA", "FR", "France"), country("USA", "US", "United States")];
const reply: PairDetail = {
  a: countries[2], b: countries[0],
  days: [
    { day: "2026-12-24", conflicts: 4, cooperation: 9, goldstein: 1.2, full: true },
    { day: "2026-12-25", conflicts: null, cooperation: null, goldstein: null, full: false },
    { day: "2026-12-26", conflicts: 2, cooperation: 3, goldstein: -1, full: false },
  ],
  votes: { year: 2025, a: 2.9, b: -0.4, gap: 3.3, rank: 150, of: 190 },
  events: [],
};
let answer: PairDetail;
let asked: string[];
beforeEach(() => {
  act(resetTracker);
  answer = reply; asked = [];
  vi.stubGlobal("fetch", async (url: string) => { asked.push(url); return new Response(JSON.stringify(answer)); });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const show = () => render(<QueryClientProvider client={new QueryClient()}><Relationship countries={countries} /></QueryClientProvider>);

test("shows the days, says what it rests on, and flags partial days", async () => {
  show();
  expect(await screen.findByRole("figure", { name: /Events between United States and China/ })).toBeTruthy();
  expect(screen.getByText(/Based on news coverage and UN votes/)).toBeTruthy();
  expect(screen.getByText(/2 of 3 days are missing or incomplete/)).toBeTruthy();
});

test("explains the UN gap in words, with its year", async () => {
  show();
  expect(await screen.findByText(/China ranks 150th closest of 190/)).toBeTruthy();
  expect(screen.getByText(/2025/)).toBeTruthy();
});

test("a country without a UN vote record says so", async () => {
  answer = { ...reply, votes: null };
  show();
  expect(await screen.findByText(/No UN voting record for one of these/)).toBeTruthy();
});

test("choosing another country asks for that pair, and never the same one twice", async () => {
  show();
  fireEvent.change(await screen.findByLabelText("Second country"), { target: { value: "FRA" } });
  expect(renderHook(useTracker).result.current.pair).toEqual(["USA", "FRA"]);
  expect(await screen.findByRole("figure")).toBeTruthy();
  expect(asked.at(-1)).toBe("/api/pair/USA/FRA");
  const options = [...screen.getByLabelText<HTMLSelectElement>("Second country").options].map((o) => o.value);
  expect(options).not.toContain("USA");
});
