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

test("within today, a phone switches between countries and latest events", () => {
  const { container } = render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
  const app = container.querySelector(".app")!;
  const tab = (name: string) => screen.getByRole("button", { name });
  expect(tab("By country").getAttribute("aria-pressed")).toBe("true");
  expect(app.getAttribute("data-view")).toBe("countries");
  act(() => tab("Latest events").click());
  expect(app.getAttribute("data-view")).toBe("latest");
  expect(tab("Latest events").getAttribute("aria-pressed")).toBe("true");
});
