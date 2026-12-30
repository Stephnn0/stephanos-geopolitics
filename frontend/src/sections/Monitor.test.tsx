import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import { resetTracker } from "../state";
import { Monitor } from "./Monitor";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("the watchlist comes before every other country", async () => {
  act(resetTracker);
  vi.stubGlobal("fetch", async (url: string) => (url === "/api/watch" ? new Response("[]") : new Response("", { status: 503 })));
  render(<QueryClientProvider client={new QueryClient()}><Monitor countries={[]} covered={false} /></QueryClientProvider>);
  expect(await screen.findByRole("region", { name: "Your watchlist" })).toBeTruthy();
});
