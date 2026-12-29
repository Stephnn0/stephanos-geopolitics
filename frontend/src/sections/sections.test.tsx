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

test("on a phone the history maps are a third tab", async () => {
  const { container } = render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
  const tabs = within(screen.getByRole("navigation", { name: "View" }));
  await userEvent.click(tabs.getByRole("button", { name: "History maps" }));
  expect(tabs.getByRole("button", { name: "History maps" }).getAttribute("aria-current")).toBe("page");
  expect(tabs.getByRole("button", { name: "Countries" }).getAttribute("aria-current")).toBeNull();
  await userEvent.click(tabs.getByRole("button", { name: "Latest events" }));
  expect(container.querySelector(".app")!.getAttribute("data-view")).toBe("latest");
});
