import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, renderHook, screen, within } from "@testing-library/react";
import type { TrackerEvent } from "../api";
import { EventList } from "../panels/EventList";
import { resetTracker, useTracker } from "../state";
import { withQueries } from "../withQueries";
import { Notebook } from "./Notebook";

beforeEach(() => act(resetTracker));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("switches between forecasts and analyses, and says where notes are kept", async () => {
  vi.stubGlobal("fetch", async (url: string) =>
    new Response(url.includes("journal") ? '{"forecasts":[],"calibration":{"resolved":0,"needed":10,"score":null,"bands":null}}' : "[]"));
  render(<QueryClientProvider client={new QueryClient()}><Notebook countries={[]} /></QueryClientProvider>);
  expect(await screen.findByRole("region", { name: "New forecast" })).toBeTruthy();
  expect(screen.getByText(/only on this computer/)).toBeTruthy();
  act(() => within(screen.getByRole("group", { name: "Notebook view" })).getByRole("button", { name: "Analyses" }).click());
  expect(await screen.findByRole("region", { name: "New analysis" })).toBeTruthy();
});

test("the watchlist is part of the notebook", async () => {
  vi.stubGlobal("fetch", async () => new Response("[]"));
  const { result } = renderHook(useTracker);
  act(() => result.current.setNotebookView("watchlist"));
  render(<QueryClientProvider client={new QueryClient()}><Notebook countries={[]} /></QueryClientProvider>);
  expect(await screen.findByRole("region", { name: "Your watchlist" })).toBeTruthy();
});

test("any event can be added to an analysis", () => {
  const event = { id: 1, added_at: "2026-12-25T12:00:00Z", iso3: "EGY", category: "violence", actor1: "NAVY", actor2: "", place: "Suez", mentions: 3, url: "https://x.com/a", involved: [], outlets: 2 } as unknown as TrackerEvent;
  vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
  render(<EventList events={[event]} />, { wrapper: withQueries() });
  act(() => screen.getByRole("button", { name: /^Add to analysis/ }).click());
  const { section, draft } = renderHook(useTracker).result.current;
  expect([section, draft?.url]).toEqual(["notebook", "https://x.com/a"]);
  expect(draft?.text).toMatch(/Navy → Unknown.*Suez/);
});
