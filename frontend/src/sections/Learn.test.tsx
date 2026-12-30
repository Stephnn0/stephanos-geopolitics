import { act, cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { STEPS, stepsOf } from "../learn/steps";
import { resetTracker, useTracker } from "../state";
import { Learn } from "./Learn";

beforeEach(() => { act(resetTracker); localStorage.clear(); });
afterEach(cleanup);
const tracker = () => renderHook(useTracker).result.current;
const step = (name: RegExp) => screen.getByRole("button", { name });
const click = (name: RegExp | string) => act(() => screen.getByRole("button", { name }).click());

test("the path shows every step, and marks where to start", () => {
  const { container } = render(<Learn />);
  expect(container.querySelectorAll(".step")).toHaveLength(STEPS.length);
  expect(container.querySelectorAll('[data-state="next"]')).toHaveLength(1);
  expect(step(/What geopolitics is/).textContent).toContain("Start here");
});

test("the filter keeps one level and shows its progress", () => {
  localStorage.setItem("lessons-read", '["states"]');
  const { container } = render(<Learn />);
  const filter = within(screen.getByRole("group", { name: "Level" }));
  expect(filter.getAllByRole("button").map((b) => b.textContent)).toEqual([
    `All1 of ${STEPS.length}`, `Beginner1 of ${stepsOf("beginner").length}`,
    `Medium0 of ${stepsOf("intermediate").length}`, `Advanced0 of ${stepsOf("advanced").length}`,
  ]);
  act(() => filter.getByRole("button", { name: /Advanced/ }).click());
  expect(container.querySelectorAll(".step")).toHaveLength(stepsOf("advanced").length);
  expect(screen.queryByRole("heading", { name: "Beginner" })).toBeNull();
  expect(step(/Testing rival explanations/).textContent).toContain("Up next");
});

test("a step opens a bubble that says what it is; Escape or a second tap closes it", () => {
  render(<Learn />);
  click(/States and sovereignty/);
  const states = step(/States and sovereignty/);
  expect(states.getAttribute("aria-expanded")).toBe("true");
  fireEvent.keyDown(states, { key: "Escape" });
  expect(states.getAttribute("aria-expanded")).toBe("false");
  act(() => states.click());
  act(() => states.click());
  expect(screen.queryByRole("button", { name: "Start lesson" })).toBeNull();
});

test("a lesson is finished with one button, which returns to the path and moves it on", () => {
  render(<Learn />);
  click(/What geopolitics is/);
  click("Start lesson");
  expect(tracker().lesson).toBe("what-is-geopolitics");
  click("Finish lesson");
  expect(tracker().lesson).toBeNull();
  expect(step(/What geopolitics is/).textContent).toContain("Done");
  expect(step(/States and sovereignty/).textContent).toContain("Up next");
});

test("a tool opens its own screen and counts as done", () => {
  render(<Learn />);
  click(/Put two countries together/);
  click("Open tool");
  const { section, worldView } = tracker();
  expect([section, worldView]).toEqual(["world", "pair"]);
  expect(JSON.parse(localStorage.getItem("lessons-read")!)).toEqual(["tool:pair"]);
});

test("a finished step can be opened again or marked as not done", () => {
  localStorage.setItem("lessons-read", '["states"]');
  render(<Learn />);
  click(/States and sovereignty/);
  expect(screen.getByRole("button", { name: "Read again" })).toBeTruthy();
  click("Mark as not done");
  expect(step(/States and sovereignty/).textContent).not.toContain("Done");
});

test("the end of a level says what is left, then that it is complete", () => {
  localStorage.setItem("lessons-read", JSON.stringify(stepsOf("beginner").map((s) => s.id)));
  render(<Learn />);
  expect(screen.getByText("Beginner complete")).toBeTruthy();
  expect(screen.getByText(`${stepsOf("advanced").length} steps to finish Advanced`)).toBeTruthy();
});

test("an open lesson shows its text, sources and something to try", () => {
  const { openLesson } = tracker();
  act(() => openLesson("states"));
  render(<Learn />);
  expect(screen.getByRole("heading", { name: "States and sovereignty" })).toBeTruthy();
  expect(screen.getByText(/Montevideo Convention of 1933/)).toBeTruthy();
  expect(screen.getByRole("link", { name: "United Nations Charter" }).getAttribute("rel")).toBe("noopener noreferrer");
  click(/See how states and borders/);
  expect(tracker().section).toBe("history");
});

test("a reader can leave a lesson without finishing it", () => {
  const { openLesson } = tracker();
  act(() => openLesson("states"));
  render(<Learn />);
  click("Back to the path");
  expect(step(/States and sovereignty/).textContent).not.toContain("Done");
});
