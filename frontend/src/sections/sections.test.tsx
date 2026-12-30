import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";
import { resetTracker } from "../state";

beforeEach(() => { act(resetTracker); vi.stubGlobal("fetch", async () => new Response("", { status: 503 })); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("the top bar switches between today and the history maps", async () => {
  render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
  const nav = within(screen.getByRole("navigation", { name: "Sections" }));
  expect(nav.getByRole("button", { name: "Today" }).getAttribute("aria-current")).toBe("page");
  expect(screen.getByRole("combobox")).toBeTruthy();
  await userEvent.click(nav.getByRole("button", { name: "History maps" }));
  expect(screen.queryByRole("combobox")).toBeNull(); // country search belongs to today's news
  expect(screen.queryByText("News from the last")).toBeNull();
  await userEvent.click(nav.getByRole("button", { name: "Today" }));
  expect(screen.getByText("News from the last")).toBeTruthy();
});

test("the phone tabs are the same sections as the top bar", async () => {
  render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
  const tabs = within(screen.getByRole("navigation", { name: "Sections, bottom" }));
  const names = within(screen.getByRole("navigation", { name: "Sections" })).getAllByRole("button").map((b) => b.textContent);
  expect(tabs.getAllByRole("button").map((b) => b.textContent)).toEqual(names);
  await userEvent.click(tabs.getByRole("button", { name: "Learn" }));
  expect(tabs.getByRole("button", { name: "Learn" }).getAttribute("aria-current")).toBe("page");
  expect(screen.getByRole("heading", { name: "Learn geopolitics" })).toBeTruthy();
});
