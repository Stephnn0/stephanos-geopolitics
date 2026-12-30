import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";
import { resetTracker } from "../state";

beforeEach(() => { act(resetTracker); vi.stubGlobal("fetch", async () => new Response("", { status: 503 })); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("the app opens on the path, and the top bar leads everywhere", async () => {
  render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
  const nav = within(screen.getByRole("navigation", { name: "Sections" }));
  expect(nav.getByRole("button", { name: "Path" }).getAttribute("aria-current")).toBe("page");
  expect(screen.getByRole("heading", { name: "Your path" })).toBeTruthy();
  expect(screen.queryByRole("combobox")).toBeNull(); // country search belongs to today's news
  await userEvent.click(nav.getByRole("button", { name: "Today" }));
  expect(screen.getByRole("combobox")).toBeTruthy();
  expect(screen.getByText("News from the last")).toBeTruthy();
  await userEvent.click(nav.getByRole("button", { name: "Maps" }));
  expect(screen.queryByText("News from the last")).toBeNull();
});

test("the phone tabs are the same sections as the top bar", async () => {
  render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
  const tabs = within(screen.getByRole("navigation", { name: "Sections, bottom" }));
  const names = within(screen.getByRole("navigation", { name: "Sections" })).getAllByRole("button").map((b) => b.textContent);
  expect(tabs.getAllByRole("button").map((b) => b.textContent)).toEqual(names);
  await userEvent.click(tabs.getByRole("button", { name: "World" }));
  expect(tabs.getByRole("button", { name: "World" }).getAttribute("aria-current")).toBe("page");
});
