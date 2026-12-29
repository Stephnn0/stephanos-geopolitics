import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import { App } from "./App";
import { resetTracker } from "./state";

beforeEach(() => {
  act(resetTracker);
  vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("the phone tabs switch between countries and latest events", () => {
  const { container } = render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
  const app = container.querySelector(".app")!;
  const tab = (name: string) => screen.getByRole("button", { name });
  expect(tab("Countries").getAttribute("aria-current")).toBe("page");
  expect(app.getAttribute("data-view")).toBe("countries");
  act(() => tab("Latest events").click());
  expect(app.getAttribute("data-view")).toBe("latest");
  expect(tab("Latest events").getAttribute("aria-current")).toBe("page");
});
