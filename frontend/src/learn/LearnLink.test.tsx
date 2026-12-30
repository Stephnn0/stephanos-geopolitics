import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import { resetTracker, useTracker } from "../state";
import { LearnLink } from "./LearnLink";

afterEach(() => { cleanup(); act(resetTracker); });

test("opens the lesson it names", () => {
  render(<LearnLink id="tension-score">What is this?</LearnLink>);
  act(() => screen.getByRole("button", { name: "What is this?" }).click());
  const { section, lesson } = renderHook(useTracker).result.current;
  expect([section, lesson]).toEqual(["learn", "tension-score"]);
});
