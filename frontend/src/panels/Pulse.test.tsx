import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { CountryScore, Status, TrackerEvent } from "../api";
import { useStatus } from "../queries";
import { resetTracker } from "../state";
import { withQueries } from "../withQueries";
import { Pulse } from "./Pulse";

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString();
const status = (change: Partial<Status> = {}): Status => ({
  last_success: minutesAgo(6), last_error: null, offline: false, syncing: false,
  files_loaded: 0, files_total: 0, coverage_hours: 48, data_through: minutesAgo(10), ...change,
});
const event = (id: number): TrackerEvent => ({
  id, added_at: minutesAgo(9), iso3: "FRA", category: "protest", actor1: "FRANCE", actor2: "", place: "Paris", lat: null, lon: null,
  mentions: 5, url: `https://example.com/${id}`, involved: [{ iso3: "FRA", iso2: "FR", name: "France" }], outlets: 1,
});
const country = (events: number, conflicts: number) => ({ iso3: "FRA", iso2: "FR", name: "France", continent: "Europe", score: null, change: null, events, conflicts }) as CountryScore;
let replies: Record<string, unknown>;
let sent: string[];

beforeEach(() => {
  act(resetTracker);
  sent = [];
  replies = { status: status(), top: [event(1), event(2)], summaries: { 1: { title: "March in Paris", text: "Thousands took part." }, 2: { title: null, text: null } } };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const path = url.replace("/api/", "").split("?")[0];
    if (init?.method === "POST") sent.push(path);
    return path in replies ? Response.json(await replies[path]) : new Response("", { status: 503 });
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const Live = () => <Pulse countries={[country(30, 10), country(20, 5)]} status={useStatus().data} />;
const show = () => render(<Live />, { wrapper: withQueries() });

test("says how long ago the news was refreshed, and how much there is", async () => {
  show();
  expect(await screen.findByText("Refreshed 6 min ago")).toBeTruthy();
  expect(screen.getByRole("region", { name: "Amount of news" }).textContent).toMatch(/50 events in 24 hours.*15 bad, 35 good/);
});

test("the top news has headlines and descriptions, or the event itself without them", async () => {
  show();
  expect(await screen.findByText("March in Paris")).toBeTruthy();
  const rows = within(screen.getByRole("region", { name: "Top 3 news" })).getAllByRole("listitem");
  expect(rows[0].textContent).toContain("Thousands took part.");
  expect(rows[1].textContent).toContain("France → Unknown: Protest, Paris");
});

test("refresh asks the server once at a time, and shows the new time", async () => {
  show();
  await screen.findByText("Refreshed 6 min ago");
  let arrive!: (s: Status) => void;
  replies.refresh = new Promise((r) => (arrive = r));
  const button = screen.getByRole("button", { name: "Refresh" });
  await userEvent.click(button);
  await userEvent.click(button);
  expect(sent).toEqual(["refresh"]);
  expect(screen.getByText("Refreshing")).toBeTruthy();
  replies.status = status({ last_success: minutesAgo(0) });
  await act(async () => arrive(replies.status as Status));
  expect(await screen.findByText("Refreshed just now")).toBeTruthy();
});

test("a refresh that fails says why", async () => {
  show();
  await screen.findByText("Refreshed 6 min ago");
  await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
  expect(await screen.findByText(/refresh failed/)).toBeTruthy();
  replies.refresh = status({ offline: true });
  await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
  expect(await screen.findByText("GDELT could not be reached.")).toBeTruthy();
});
