import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Status } from "../api";
import { resetTracker, useTracker } from "../state";
import { PeriodBar } from "./PeriodBar";
import { TopBar } from "./TopBar";

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString();
const status = (change: Partial<Status> = {}): Status => ({
  last_success: minutesAgo(6), last_error: null, offline: false, syncing: false,
  files_loaded: 0, files_total: 0, coverage_hours: 48, data_through: minutesAgo(10), ...change,
});

beforeEach(() => act(resetTracker));
afterEach(cleanup);

test("shows how old the data is", () => {
  const { setSection } = renderHook(useTracker).result.current;
  act(() => setSection("monitor"));
  render(<TopBar status={status()} countries={[]} />);
  expect(screen.getByText("Updated 6 min ago")).toBeTruthy();
  expect(screen.getByRole("combobox", { name: "Find a country" })).toBeTruthy();
});

test("signposts that came true show in every section", async () => {
  const { rerender } = render(<TopBar status={status()} countries={[]} met={2} />);
  const { setSection } = renderHook(useTracker).result.current;
  act(() => setSection("history"));
  await userEvent.click(screen.getByRole("button", { name: "2 signposts met" }));
  expect(renderHook(useTracker).result.current.section).toBe("monitor");
  rerender(<TopBar status={status()} countries={[]} met={1} />);
  expect(screen.getByRole("button", { name: "1 signpost met" })).toBeTruthy();
  rerender(<TopBar status={status()} countries={[]} />);
  expect(screen.queryByRole("button", { name: /met$/ })).toBeNull();
});

test("the window buttons are one choice", async () => {
  render(<PeriodBar />);
  await userEvent.click(screen.getByRole("button", { name: "7 days" }));
  expect(screen.getByRole("button", { name: "7 days" }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("button", { name: "24 hours" }).getAttribute("aria-pressed")).toBe("false");
});
