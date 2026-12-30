import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetTracker, useTracker } from "../state";
import { ViewMenu } from "./ViewMenu";

beforeEach(() => act(resetTracker));
afterEach(cleanup);
const trigger = () => screen.getByRole("button", { name: /^Show:/ });

test("the choices stay hidden until asked for, and the button says what is on", async () => {
  render(<ViewMenu />);
  expect(screen.queryByRole("button", { name: "7 days" })).toBeNull();
  expect(trigger().textContent).toContain("24 hours");
  await userEvent.click(trigger());
  await userEvent.click(screen.getByRole("button", { name: "7 days" }));
  expect(renderHook(useTracker).result.current.window).toBe("7d");
  expect(screen.queryByRole("button", { name: "3 days" })).toBeNull(); // chosen, so closed
  expect(trigger().textContent).toContain("7 days");
  expect(document.activeElement).toBe(trigger());
});

test("a view without a period names itself and offers no period", async () => {
  render(<ViewMenu />);
  await userEvent.click(trigger());
  await userEvent.click(screen.getByRole("button", { name: "Latest events" }));
  expect(trigger().textContent).toContain("Latest events");
  await userEvent.click(trigger());
  expect(screen.getByRole("button", { name: "Latest events" }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.queryByRole("button", { name: "7 days" })).toBeNull();
});

test("Escape and a click outside close it", async () => {
  render(<><ViewMenu /><p>outside</p></>);
  await userEvent.click(trigger());
  await userEvent.keyboard("{Escape}");
  expect(trigger().getAttribute("aria-expanded")).toBe("false");
  await userEvent.click(trigger());
  await userEvent.click(screen.getByText("outside"));
  expect(trigger().getAttribute("aria-expanded")).toBe("false");
});
