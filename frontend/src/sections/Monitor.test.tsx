import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import { resetTracker } from "../state";
import { Monitor } from "./Monitor";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("today opens with the top countries, without the watchlist or unusual news", async () => {
  act(resetTracker);
  vi.stubGlobal("fetch", async () => new Response("[]"));
  const france = { iso3: "FRA", iso2: "FR", name: "France", continent: "Europe", events: 9, conflicts: 4, score: null, change: null };
  render(<QueryClientProvider client={new QueryClient()}><Monitor countries={[france]} covered={false} /></QueryClientProvider>);
  expect(screen.getAllByRole("region").map((r) => r.getAttribute("aria-label"))).toEqual(["Most good news", "Most bad news", "Most news overall", "Europe"]);
});
