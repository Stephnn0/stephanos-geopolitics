import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import { App } from "./App";
import { resetTracker, useTracker } from "./state";

beforeEach(() => {
  act(resetTracker);
  const { setSection } = renderHook(useTracker).result.current;
  act(() => setSection("monitor"));
  vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("today has three tabs: by country, latest events, and what the numbers mean", () => {
  render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
  const tab = (name: string) => screen.getByRole("button", { name });
  expect(tab("By country").getAttribute("aria-pressed")).toBe("true");
  expect(screen.queryByRole("region", { name: "Latest events" })).toBeNull();
  act(() => tab("Latest events").click());
  expect(screen.getByRole("region", { name: "Latest events" })).toBeTruthy();
  expect(screen.queryByText("News from the last")).toBeNull(); // the period does not apply here
  act(() => tab("Explained").click());
  expect(screen.getByRole("region", { name: "The levels" })).toBeTruthy();
});
