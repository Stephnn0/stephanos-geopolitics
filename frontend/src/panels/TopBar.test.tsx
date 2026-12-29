import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Status } from "../api";
import { resetTracker } from "../state";
import { TopBar } from "./TopBar";

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString();
export const status = (change: Partial<Status> = {}): Status => ({
  last_success: minutesAgo(6), last_error: null, offline: false, syncing: false,
  files_loaded: 0, files_total: 0, coverage_hours: 48, data_through: minutesAgo(10), ...change,
});

beforeEach(() => act(resetTracker));

test("shows how old the data is", () => {
  render(<TopBar status={status()} />);
  expect(screen.getByText("Updated 6 min ago")).toBeTruthy();
});

test("the window buttons are one choice", async () => {
  render(<TopBar status={status()} />);
  await userEvent.click(screen.getByRole("button", { name: "7 days" }));
  expect(screen.getByRole("button", { name: "7 days" }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("button", { name: "24 hours" }).getAttribute("aria-pressed")).toBe("false");
});
