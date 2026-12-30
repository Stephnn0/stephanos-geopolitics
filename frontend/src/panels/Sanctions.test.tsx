import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import type { SanctionsList } from "../api";
import { Sanctions } from "./Sanctions";

let answer: SanctionsList | null;
beforeEach(() => vi.stubGlobal("fetch", async () => new Response(JSON.stringify(answer), { status: answer ? 200 : 503 })));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const show = () => render(<QueryClientProvider client={client()}><Sanctions iso3="ESP" /></QueryClientProvider>);
const age = { fetched_at: "2026-12-29T10:00:00Z", stale: false };

test("says how many names, what that does not mean, and the largest programmes", async () => {
  answer = { ...age, names: 1249, programs: [["A", 9], ["B", 8], ["C", 7], ["D", 6], ["E", 5], ["F", 4]] };
  show();
  expect(await screen.findByText(
    "1,249 names on the US sanctions list have an address here. This does not mean the country itself is sanctioned.",
  )).toBeTruthy();
  expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["A9", "B8", "C7", "D6", "E5"]);
});

test("one name, none, and no list read differently", async () => {
  answer = { ...age, names: 1, programs: [["A", 1]] };
  const one = show();
  expect(await screen.findByText(/^1 name on the US sanctions list has an address here/)).toBeTruthy();
  one.unmount();
  answer = { ...age, names: 0, programs: [] };
  const none = show();
  expect(await screen.findByText("No name on the US sanctions list has an address here.")).toBeTruthy();
  none.unmount();
  answer = null;
  show();
  expect(await screen.findByText(/unavailable right now/)).toBeTruthy();
});
