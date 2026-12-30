import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import type { Signpost } from "../api";
import { resetTracker } from "../state";
import { CountrySignposts } from "./Signposts";
import { SignpostsMet } from "./SignpostsMet";

let rules: Signpost[];
let sent: [string, string, unknown][];
let broken: boolean;
const rule = (change: Partial<Signpost> = {}): Signpost => ({ id: 1, iso3: "FRA", iso2: "FR", name: "France", metric: "conflicts",
  threshold: 500, created_at: "2026-12-25T12:00:00Z", met_at: null, above: false, new: false, ...change });
beforeEach(() => {
  act(resetTracker); rules = []; sent = []; broken = false;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const path = url.replace("/api/", "");
    const method = init.method ?? "GET";
    if (method !== "GET") {
      if (broken) return new Response("", { status: 503 });
      sent.push([method, path, init.body ? JSON.parse(init.body as string) : null]);
      if (path === "signposts") rules = [rule(JSON.parse(init.body as string)), ...rules];
      if (path === "signposts/seen") rules = rules.map((r) => ({ ...r, new: false }));
      if (method === "DELETE" && path.startsWith("signposts/")) rules = [];
    }
    return new Response(JSON.stringify(rules));
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const show = (children: ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>);

test("a failed save says so", async () => {
  broken = true;
  show(<CountrySignposts iso3="FRA" />);
  await userEvent.click(await screen.findByRole("button", { name: "Add signpost" }));
  expect(await screen.findByText("Could not save. Try again.")).toBeTruthy();
});

test("a signpost is set, listed and removed", async () => {
  show(<CountrySignposts iso3="FRA" />);
  await userEvent.selectOptions(await screen.findByLabelText("Tell me when"), "conflicts");
  await userEvent.clear(screen.getByLabelText("reaches"));
  await userEvent.type(screen.getByLabelText("reaches"), "500");
  await userEvent.click(screen.getByRole("button", { name: "Add signpost" }));
  expect(await screen.findByText("Bad news events in 24 hours reach 500")).toBeTruthy();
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

test("signposts that came true can be opened and cleared", async () => {
  rules = [rule({ id: 2, new: true, above: true, met_at: "2026-12-25T12:00:00Z" }), rule({ id: 3, threshold: 900 })];
  show(<SignpostsMet />);
  expect(await screen.findByText(/France: Bad news events in 24 hours reach 500/)).toBeTruthy();
  expect(screen.queryByText(/reach 900/)).toBeNull(); // not true yet
  await userEvent.click(screen.getByRole("button", { name: "Mark as seen" }));
  expect(await screen.findByText(/^Nothing new/)).toBeTruthy();
});
