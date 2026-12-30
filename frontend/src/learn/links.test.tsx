import { act, cleanup, render, renderHook } from "@testing-library/react";
import { Guide } from "../panels/Guide";
import { Sidebar } from "../panels/Sidebar";
import { resetTracker, useTracker } from "../state";
import { withQueries } from "../withQueries";
import { LESSONS } from "./lessons";

afterEach(() => { cleanup(); act(resetTracker); });

test.each([
  ["the guide", <Guide countries={[]} />, "tension-score"],
  ["latest events", <Sidebar feed={[]} />, "reading-events"],
])("%s links to the lesson that explains it", (_, screenPart, id) => {
  const { container } = render(screenPart, { wrapper: withQueries() });
  act(() => container.querySelector<HTMLButtonElement>(".learn-link")!.click());
  expect(renderHook(useTracker).result.current.lesson).toBe(id);
  expect(LESSONS.some((l) => l.id === id)).toBe(true);
});
