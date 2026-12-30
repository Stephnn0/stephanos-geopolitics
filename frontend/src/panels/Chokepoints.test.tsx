import { act, cleanup, render, screen } from "@testing-library/react";
import type { Chokepoint, Chokepoints as Reply, TrackerEvent } from "../api";
import { withQueries } from "../withQueries";
import { Chokepoints } from "./Chokepoints";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const event = { id: 1, added_at: "2026-12-25T12:00:00Z", iso3: "EGY", category: "violence", actor1: "NAVY", actor2: "", place: "Suez", mentions: 3, url: "https://x.com/a", involved: [], outlets: 2 } as unknown as TrackerEvent;
const point = (i: number, change: Partial<Chokepoint> = {}): Chokepoint => ({ id: `c${i}`, name: `Strait ${i}`, lat: 0, lon: 0, ships_per_day: 54.2, tankers_per_day: 17.6, nearby_conflicts: 0, events: [], ...change });
const reply = (...points: Chokepoint[]): Reply => ({ fetched_at: "2026-12-29T10:00:00Z", stale: false, chokepoints: points });

test("shows traffic as typical, never live, and the news nearby", () => {
  vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
  render(<Chokepoints data={reply(point(1, { nearby_conflicts: 4, events: [event] }))} failed={false} />, { wrapper: withQueries() });
  expect(screen.getByText(/Typical traffic, not live/)).toBeTruthy();
  expect(screen.getByText("54 ships a day, 18 of them tankers")).toBeTruthy();
  expect(screen.getByText("4 bad news events nearby")).toBeTruthy();
  expect(screen.getByText(/Navy → Unknown/)).toBeTruthy();
});

test("quiet ones are counted and can be shown", () => {
  render(<Chokepoints data={reply(...Array.from({ length: 9 }, (_, i) => point(i)))} failed={false} />);
  expect(screen.getAllByText(/^Strait \d/)).toHaveLength(6);
  act(() => screen.getByRole("button", { name: "Show all 9" }).click());
  expect(screen.getAllByText(/^Strait \d/)).toHaveLength(9);
  expect(screen.getAllByText("No bad news events nearby")).toHaveLength(9);
});

test("unknown tankers and an unavailable source", () => {
  const { rerender } = render(<Chokepoints data={reply(point(1, { tankers_per_day: null }))} failed={false} />);
  expect(screen.getByText("54 ships a day")).toBeTruthy();
  rerender(<Chokepoints data={undefined} failed />);
  expect(screen.getByText(/unavailable right now/)).toBeTruthy();
});
