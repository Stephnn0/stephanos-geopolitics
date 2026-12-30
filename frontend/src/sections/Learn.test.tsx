import { act, cleanup, render, renderHook, screen, within } from "@testing-library/react";
import { resetTracker, useTracker } from "../state";
import { Learn } from "./Learn";

beforeEach(() => { act(resetTracker); localStorage.clear(); });
afterEach(cleanup);
const tracker = () => renderHook(useTracker).result.current;

test("the list groups lessons by level and opens one", () => {
  render(<Learn />);
  const advanced = within(screen.getByRole("region", { name: "Advanced" }));
  expect(advanced.getAllByRole("button")).toHaveLength(6);
  act(() => advanced.getByRole("button", { name: /Indicators and warning/ }).click());
  expect(tracker().lesson).toBe("indicators");
});

test("read lessons are marked and counted", () => {
  localStorage.setItem("lessons-read", '["states"]');
  render(<Learn />);
  expect(screen.getByText("1 of 18 read")).toBeTruthy();
  expect(screen.getByRole("button", { name: /States and sovereignty/ }).textContent).toContain("Read");
});

test("an open lesson shows its text, sources and something to try", () => {
  const { openLesson } = tracker();
  act(() => openLesson("states"));
  render(<Learn />);
  expect(screen.getByRole("heading", { name: "States and sovereignty" })).toBeTruthy();
  expect(screen.getByText(/Montevideo Convention of 1933/)).toBeTruthy();
  const source = screen.getByRole("link", { name: "United Nations Charter" });
  expect(source.getAttribute("rel")).toBe("noopener noreferrer");
  act(() => screen.getByRole("button", { name: "Mark as read" }).click());
  expect(screen.getByRole("button", { name: "Mark as not read" })).toBeTruthy();
  act(() => screen.getByRole("button", { name: /See how states and borders/ }).click());
  expect(tracker().section).toBe("history");
});

test("a reader can go on to the next lesson or back to the list", () => {
  const { openLesson } = tracker();
  act(() => openLesson("states"));
  render(<Learn />);
  act(() => screen.getByRole("button", { name: /Why geography matters/ }).click());
  expect(tracker().lesson).toBe("geography");
  act(() => screen.getByRole("button", { name: "All lessons" }).click());
  expect(screen.getByRole("heading", { name: "Learn geopolitics" })).toBeTruthy();
});
