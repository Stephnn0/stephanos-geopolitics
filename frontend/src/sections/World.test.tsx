import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import { resetTracker } from "../state";
import { World } from "./World";

beforeEach(() => { act(resetTracker); vi.stubGlobal("fetch", async () => new Response("", { status: 503 })); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("switches between its views", () => {
  render(<QueryClientProvider client={new QueryClient()}><World countries={[]} /></QueryClientProvider>);
  const views = within(screen.getByRole("group", { name: "World view" }));
  act(() => views.getByRole("button", { name: "Two countries" }).click());
  expect(views.getByRole("button", { name: "Two countries" }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("region", { name: "Two countries" })).toBeTruthy();
  act(() => views.getByRole("button", { name: "Compare" }).click());
  expect(screen.getByRole("region", { name: "Compare countries" })).toBeTruthy();
});

test("opens on the global picture", () => {
  render(<QueryClientProvider client={new QueryClient()}><World countries={[]} /></QueryClientProvider>);
  for (const name of ["Global risk", "Where fighting is most likely", "Straits and canals"]) {
    expect(screen.getByRole("region", { name })).toBeTruthy();
  }
});
