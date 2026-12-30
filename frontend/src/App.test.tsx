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

test("the views of today are chosen from one menu", () => {
  render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
  const pick = (name: string) => {
    act(() => screen.getByRole("button", { name: /^Show:/ }).click());
    act(() => screen.getByRole("button", { name }).click());
  };
  expect(screen.queryByRole("button", { name: "Explained" })).toBeNull();
  pick("Latest events");
  expect(screen.getByRole("region", { name: "Latest events" })).toBeTruthy();
  pick("Explained");
  expect(screen.getByRole("region", { name: "The levels" })).toBeTruthy();
});
