import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";
import { resetTracker } from "../state";

beforeEach(() => { act(resetTracker); vi.stubGlobal("fetch", async () => new Response("", { status: 503 })); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("the app opens on the globe, and the bar at the bottom leads everywhere", async () => {
  render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
  const nav = within(screen.getByRole("navigation", { name: "Sections" }));
  expect(nav.getAllByRole("button").map((b) => b.textContent)).toEqual(["Globe", "World", "Maps", "Learning", "Notebook"]);
  expect(nav.getByRole("button", { name: "Globe" }).getAttribute("aria-current")).toBe("page");
  expect(screen.getByRole("combobox")).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull(); // nothing covers it
  await userEvent.click(nav.getByRole("button", { name: "Learning" }));
  expect(screen.getByRole("heading", { name: "Learning" })).toBeTruthy();
  expect(screen.queryByRole("combobox")).toBeNull(); // country search belongs to the globe
});
