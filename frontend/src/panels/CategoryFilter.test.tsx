import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetTracker, useTracker } from "../state";
import { CategoryFilter } from "./CategoryFilter";

const chosen = () => renderHook(useTracker).result.current.categories;
const trigger = () => screen.getByRole("button", { name: /categor/i });
beforeEach(() => act(resetTracker));
afterEach(cleanup);

test("opens to six checkboxes, and says how many are on", async () => {
  render(<CategoryFilter />);
  expect(screen.queryByRole("checkbox")).toBeNull();
  await userEvent.click(trigger());
  expect(screen.getAllByRole("checkbox")).toHaveLength(6);
  expect(trigger().textContent).toContain("All categories");
  await userEvent.click(screen.getByRole("checkbox", { name: "Protest" }));
  expect(chosen()).not.toContain("protest");
  expect(trigger().textContent).toContain("5 of 6 categories");
});

test("select all appears once something is off", async () => {
  render(<CategoryFilter />);
  await userEvent.click(trigger());
  expect(screen.queryByRole("button", { name: "Select all" })).toBeNull();
  await userEvent.click(screen.getByRole("checkbox", { name: "Violence" }));
  await userEvent.click(screen.getByRole("button", { name: "Select all" }));
  expect(chosen()).toHaveLength(6);
});

test("Esc closes only the menu and returns focus; a click elsewhere closes it too", async () => {
  const onEsc = vi.fn((e: KeyboardEvent) => e.defaultPrevented);
  window.addEventListener("keydown", onEsc);
  render(<><CategoryFilter /><p>elsewhere</p></>);
  await userEvent.click(trigger());
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(document.activeElement).toBe(trigger());
  expect(onEsc).toHaveLastReturnedWith(true); // so the country panel stays open
  await userEvent.click(trigger());
  await userEvent.click(screen.getByText("elsewhere"));
  expect(screen.queryByRole("checkbox")).toBeNull();
  window.removeEventListener("keydown", onEsc);
});
