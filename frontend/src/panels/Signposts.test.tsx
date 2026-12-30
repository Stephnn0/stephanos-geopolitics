import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import type { CountryScore, Signpost } from "../api";
import { resetTracker } from "../state";
import { CountrySignposts, WatchButton } from "./Signposts";
import { Watchlist } from "./Watchlist";

let watched: string[];
let rules: Signpost[];
let sent: [string, string, unknown][];
let broken: boolean;
const rule = (change: Partial<Signpost> = {}): Signpost => ({ id: 1, iso3: "FRA", iso2: "FR", name: "France", metric: "conflicts",
  threshold: 500, created_at: "2026-12-25T12:00:00Z", met_at: null, above: false, new: false, ...change });
beforeEach(() => {
  act(resetTracker); watched = []; rules = []; sent = []; broken = false;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const path = url.replace("/api/", "");
    const method = init.method ?? "GET";
    if (method !== "GET") {
      if (broken) return new Response("", { status: 503 });
      sent.push([method, path, init.body ? JSON.parse(init.body as string) : null]);
      if (path.startsWith("watch/")) watched = method === "PUT" ? [...watched, path.slice(6)] : [];
      if (path === "signposts") rules = [rule(JSON.parse(init.body as string)), ...rules];
      if (path === "signposts/seen") rules = rules.map((r) => ({ ...r, new: false }));
      if (method === "DELETE" && path.startsWith("signposts/")) rules = [];
    }
    return new Response(JSON.stringify(path.startsWith("watch") ? watched : rules));
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const show = (children: ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>);

test("watching a country is a switch", async () => {
  show(<WatchButton iso3="FRA" />);
  const button = await screen.findByRole("button", { name: "Watch" });
  expect(button.getAttribute("aria-pressed")).toBe("false");
  await userEvent.click(button);
  await waitFor(() => expect(button.getAttribute("aria-pressed")).toBe("true"));
  expect(watched).toEqual(["FRA"]);
});

test("a failed save says so", async () => {
  broken = true;
  show(<WatchButton iso3="FRA" />);
  await userEvent.click(await screen.findByRole("button", { name: "Watch" }));
  expect(await screen.findByText("Could not save. Try again.")).toBeTruthy();
});

test("a signpost is set, listed and removed", async () => {
  show(<CountrySignposts iso3="FRA" />);
  await userEvent.selectOptions(await screen.findByLabelText("Tell me when"), "conflicts");
  await userEvent.clear(screen.getByLabelText("reaches"));
  await userEvent.type(screen.getByLabelText("reaches"), "500");
  await userEvent.click(screen.getByRole("button", { name: "Add signpost" }));
  expect(await screen.findByText("Conflict events in 24 hours reach 500")).toBeTruthy();
  expect(sent[0]).toEqual(["POST", "signposts", { iso3: "FRA", metric: "conflicts", threshold: 500 }]);
  await userEvent.click(screen.getByRole("button", { name: /Remove/ }));
  await waitFor(() => expect(screen.queryByText(/reach 500/)).toBeNull());
});

test("unusual news needs no number", async () => {
  show(<CountrySignposts iso3="FRA" />);
  await userEvent.selectOptions(await screen.findByLabelText("Tell me when"), "unusual");
  expect(screen.queryByLabelText("reaches")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Add signpost" }));
  await waitFor(() => expect(sent[0]?.[2]).toEqual({ iso3: "FRA", metric: "unusual", threshold: null }));
});

const countries = [{ iso3: "FRA", iso2: "FR", name: "France", conflicts: 1200, score: 41 }, { iso3: "DEU", iso2: "DE", name: "Germany", conflicts: 3, score: null }] as CountryScore[];

test("the watchlist explains itself when empty", async () => {
  show(<Watchlist countries={countries} />);
  expect(await screen.findByText(/Open a country and press Watch/)).toBeTruthy();
});

test("watched countries show their numbers, and signposts that came true can be cleared", async () => {
  watched = ["FRA", "DEU"];
  rules = [rule({ id: 2, new: true, above: true, met_at: "2026-12-25T12:00:00Z" }), rule({ id: 3, threshold: 900 })];
  show(<Watchlist countries={countries} />);
  expect((await screen.findByRole("button", { name: /^France(?!:)/ })).textContent).toContain("1,200");
  expect(screen.getByRole("button", { name: /^Germany/ }).textContent).toContain("Not enough data");
  expect(screen.getByText(/France: Conflict events in 24 hours reach 500/)).toBeTruthy();
  expect(screen.queryByText(/reach 900/)).toBeNull(); // not true yet
  await userEvent.click(screen.getByRole("button", { name: "Mark as seen" }));
  await waitFor(() => expect(screen.queryByText(/reach 500/)).toBeNull());
});
